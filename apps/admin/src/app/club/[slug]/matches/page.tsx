import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CreateMatchForm } from './create-match-form';
import { GatePolicyForm } from './gate-policy-form';

export default async function ClubMatchesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name, gate_open_offset_minutes')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) notFound();

  const { data: capabilities } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  if (!Array.isArray(capabilities) || !capabilities.includes('MANAGE_MATCHES')) {
    redirect(`/club/${slug}`);
  }

  const [{ data: venues }, { data: matches }] = await Promise.all([
    supabase
      .from('venues')
      .select('id, name, is_home, is_default')
      .eq('tenant_id', tenant.id)
      .order('name'),
    supabase
      .from('matches')
      .select(
        'id, competition, season, opponent, opponent_short, kick_off_at, status, is_home_game, venue:venues(name)',
      )
      .eq('tenant_id', tenant.id)
      .order('kick_off_at', { ascending: true }),
  ]);

  const homeVenueId =
    venues?.find((venue) => venue.is_default)?.id ??
    venues?.find((venue) => venue.is_home)?.id ??
    null;

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Matches</h1>
        <p className="text-sm text-slate-500">
          Schedule fixtures, configure zone pricing, and publish tickets for {tenant.name}.
        </p>
      </div>

      <GatePolicyForm
        tenantId={tenant.id}
        initialOffsetMinutes={tenant.gate_open_offset_minutes}
      />

      {venues && venues.length > 0 ? (
        <CreateMatchForm
          tenantId={tenant.id}
          venues={venues}
          homeVenueId={homeVenueId}
          gateOpenOffsetMinutes={tenant.gate_open_offset_minutes}
        />
      ) : (
        <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          Create a venue first under{' '}
          <Link href={`/club/${slug}/venues`} className="font-medium underline">
            Venues &amp; Gates
          </Link>{' '}
          before scheduling a match.
        </p>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Fixtures ({matches?.length ?? 0})</h2>
        <div className="panel table-wrap">
          <table className="table">
            <thead >
              <tr>
                <th className="px-4 py-2 font-medium">Opponent</th>
                <th className="px-4 py-2 font-medium">Competition</th>
                <th className="px-4 py-2 font-medium">Venue</th>
                <th className="px-4 py-2 font-medium">Kickoff</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody >
              {(matches ?? []).map((match) => {
                const venueName = Array.isArray(match.venue)
                  ? match.venue[0]?.name
                  : match.venue?.name;

                return (
                  <tr key={match.id}>
                    <td className="px-4 py-2">
                      <div className="font-medium">
                        {match.is_home_game ? 'vs' : '@'} {match.opponent}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {match.opponent_short}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-slate-600">
                      {match.competition} · {match.season}
                    </td>
                    <td className="px-4 py-2 text-slate-600">
                      {match.is_home_game ? (venueName ?? '—') : 'Away'}
                    </td>
                    <td className="px-4 py-2 text-slate-600">
                      {new Date(match.kick_off_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium">
                        {match.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Link
                        href={`/club/${slug}/matches/${match.id}`}
                        className="text-xs font-medium underline"
                      >
                        Pricing &amp; Publish →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
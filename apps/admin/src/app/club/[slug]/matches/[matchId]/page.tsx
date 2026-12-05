import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MatchStatusButton, ZonePriceRow } from './match-controls';

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ slug: string; matchId: string }>;
}) {
  const { slug, matchId } = await params;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name, currency')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) notFound();

  const { data: capabilities } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  if (!Array.isArray(capabilities) || !capabilities.includes('MANAGE_MATCHES')) {
    redirect(`/club/${slug}`);
  }

  const { data: match } = await supabase
    .from('matches')
    .select('id, title, opponent_name, kickoff_at, status, venue_id, venue:venues(name)')
    .eq('id', matchId)
    .eq('tenant_id', tenant.id)
    .maybeSingle();

  if (!match) notFound();

  const [{ data: zones }, { data: prices }] = await Promise.all([
    supabase
      .from('zones')
      .select('id, code, name, zone_type, capacity')
      .eq('venue_id', match.venue_id)
      .eq('tenant_id', tenant.id)
      .order('code'),
    supabase
      .from('match_zone_prices')
      .select('zone_id, price_minor')
      .eq('match_id', match.id)
      .eq('tenant_id', tenant.id),
  ]);

  const priceByZone = new Map((prices ?? []).map((p) => [p.zone_id, p.price_minor]));
  const venueName = Array.isArray(match.venue) ? match.venue[0]?.name : match.venue?.name;

  return (
    <main className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={`/club/${slug}/matches`} className="text-xs text-neutral-500 hover:underline">
            ← Back to Matches
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">{match.title}</h1>
          <p className="text-sm text-neutral-600">
            vs {match.opponent_name} · {venueName} · {new Date(match.kickoff_at).toLocaleString()}
          </p>
        </div>
        <MatchStatusButton matchId={match.id} currentStatus={match.status} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Zone Pricing</h2>
        <div className="overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-neutral-50">
              <tr>
                <th className="px-4 py-2 font-medium">Code</th>
                <th className="px-4 py-2 font-medium">Zone</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Capacity</th>
                <th className="px-4 py-2 font-medium">Ticket Price</th>
              </tr>
            </thead>
            <tbody>
              {(zones ?? []).map((zone) => (
                <ZonePriceRow
                  key={zone.id}
                  tenantId={tenant.id}
                  matchId={match.id}
                  zone={zone}
                  currency={tenant.currency ?? 'THB'}
                  initialPriceMinor={priceByZone.get(zone.id) ?? null}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
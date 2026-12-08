import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CheckinConsole } from './checkin-console';

export default async function ClubCheckinPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) notFound();

  const { data: capabilities } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  const canScan = Array.isArray(capabilities) && capabilities.includes('SCAN_TICKETS');
  const canOverride =
    Array.isArray(capabilities) && capabilities.includes('OVERRIDE_CHECKIN');

  if (!canScan && !canOverride) {
    redirect(`/club/${slug}`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: myStaff } = await supabase
    .from('staff')
    .select('id')
    .eq('tenant_id', tenant.id)
    .eq('profile_id', user?.id ?? '')
    .maybeSingle();

  // eslint-disable-next-line react-hooks/purity -- a server component computes "last 6 hours" per request
  const since = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString();

  const [{ data: matches }, { data: gates }, { data: assignments }, { data: recentScans }] =
    await Promise.all([
      supabase
        .from('matches')
        .select('id, competition, opponent, is_home_game, kick_off_at, venue_id, status')
        .eq('tenant_id', tenant.id)
        .in('status', ['DRAFT', 'SCHEDULED', 'LIVE'])
        .gte('kick_off_at', since)
        .order('kick_off_at', { ascending: true })
        .limit(50),
      supabase
        .from('gates')
        .select('id, name, code, zone:zones(id, name, venue_id)')
        .eq('tenant_id', tenant.id)
        .order('name'),
      supabase
        .from('gate_assignments')
        .select('match_id, gate_id')
        .eq('tenant_id', tenant.id)
        .eq('staff_id', myStaff?.id ?? '00000000-0000-0000-0000-000000000000'),
      supabase
        .from('ticket_scan_logs')
        .select('id, scan_result, scanned_at, gate:gates(name, code)')
        .eq('tenant_id', tenant.id)
        .order('scanned_at', { ascending: false })
        .limit(20),
    ]);

  return (
    <main className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Gate Check-In</h1>
        <p className="text-sm text-neutral-600">
          Scan or paste a ticket QR token at {tenant.name}.
        </p>
      </div>

      <CheckinConsole
        tenantId={tenant.id}
        canOverride={canOverride}
        matches={(matches ?? []).map((match) => ({
          id: match.id,
          label: `${match.is_home_game ? 'vs' : '@'} ${match.opponent} · ${match.competition} · ${new Date(
            match.kick_off_at,
          ).toLocaleString()}`,
          venueId: match.venue_id,
        }))}
        gates={(gates ?? []).map((gate) => {
          const zone = Array.isArray(gate.zone) ? gate.zone[0] : gate.zone;
          return {
            id: gate.id,
            name: gate.name,
            code: gate.code,
            zoneName: zone?.name ?? null,
            venueId: zone?.venue_id ?? null,
          };
        })}
        assignments={(assignments ?? []).map((assignment) => ({
          matchId: assignment.match_id,
          gateId: assignment.gate_id,
        }))}
      />

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Recent scans</h2>
        <div className="overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-neutral-50">
              <tr>
                <th className="px-4 py-2 font-medium">Result</th>
                <th className="px-4 py-2 font-medium">Gate</th>
                <th className="px-4 py-2 font-medium">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(recentScans ?? []).map((scan) => {
                const gate = Array.isArray(scan.gate) ? scan.gate[0] : scan.gate;
                return (
                  <tr key={scan.id}>
                    <td className="px-4 py-2 font-mono text-xs">{scan.scan_result}</td>
                    <td className="px-4 py-2 text-neutral-600">
                      {gate ? `${gate.code ?? ''} ${gate.name}`.trim() : '—'}
                    </td>
                    <td className="px-4 py-2 text-neutral-600">
                      {new Date(scan.scanned_at).toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {(recentScans ?? []).length === 0 && (
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-sm text-neutral-500">
                    No scans yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

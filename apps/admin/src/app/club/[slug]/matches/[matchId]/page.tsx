import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { MatchStatusButton, ZonePriceRow } from './match-controls';
import { GateAssignments } from './gate-assignments';
import { MatchSeatSales } from './match-seat-sales';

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
    .select(
      'id, competition, season, opponent, opponent_short, opponent_logo_url, is_home_game, kick_off_at, gates_open_at, sales_open_at, sales_close_at, status, venue_id, venue:venues(id, name)',
    )
    .eq('id', matchId)
    .eq('tenant_id', tenant.id)
    .maybeSingle();

  if (!match) notFound();

  const { data: prices } = await supabase
    .from('match_zone_prices')
    .select('zone_id, price')
    .eq('match_id', match.id)
    .eq('tenant_id', tenant.id);

  const { data: zones } = match.venue_id
    ? await supabase
        .from('zones')
        .select('id, code, name, zone_type, capacity')
        .eq('venue_id', match.venue_id)
        .eq('tenant_id', tenant.id)
        .order('code')
    : { data: [] };

  const [{ data: assignments }, { data: staff }, { data: gates }, { data: assignableStaff }] =
    await Promise.all([
    supabase
      .from('gate_assignments')
      .select('staff_id, gate_id')
      .eq('tenant_id', tenant.id)
      .eq('match_id', match.id),
    supabase
      .from('staff')
      .select('id, full_name, profile:profiles(full_name, email)')
      .eq('tenant_id', tenant.id)
      .eq('employment_status', 'ACTIVE')
      .order('full_name'),
    match.venue_id
      ? supabase
          .from('gates')
          .select('id, name, code, zone:zones!inner(id, name, venue_id)')
          .eq('tenant_id', tenant.id)
          .eq('zones.venue_id', match.venue_id)
          .order('name')
      : Promise.resolve({ data: [] }),
      supabase.rpc('list_gate_assignable_staff', { p_tenant_id: tenant.id }),
    ]);

  const priceByZone = new Map((prices ?? []).map((p) => [p.zone_id, p.price]));
  const venueName = Array.isArray(match.venue) ? match.venue[0]?.name : match.venue?.name;
  const assignableStaffIds = new Set(
    (assignableStaff ?? []).map((row) => row.staff_id),
  );

  const staffOptions = (staff ?? []).map((member) => {
    const profile = Array.isArray(member.profile) ? member.profile[0] : member.profile;
    const name = member.full_name ?? profile?.full_name ?? 'Unnamed staff';
    return {
      id: member.id,
      name,
      email: profile?.email ?? '',
      canScan: assignableStaffIds.has(member.id),
    };
  });

  const gateOptions = (gates ?? []).map((gate) => {
    const zone = Array.isArray(gate.zone) ? gate.zone[0] : gate.zone;
    return {
      id: gate.id,
      name: gate.name,
      code: gate.code,
      zoneName: zone?.name ?? null,
    };
  });

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={`/club/${slug}/matches`} className="text-xs text-slate-500 hover:underline">
            ← Back to Matches
          </Link>
          <h1 className="mt-1 text-2xl font-semibold">
            {match.is_home_game ? 'vs' : '@'} {match.opponent}
          </h1>
          <p className="text-sm text-slate-500">
            {match.competition} · {match.season} · {venueName ?? 'No venue'} ·{' '}
            {new Date(match.kick_off_at).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {match.gates_open_at
              ? `Gates open ${new Date(match.gates_open_at).toLocaleString()}`
              : 'Gates open time not set'}
            {match.sales_close_at
              ? ` · Sales close ${new Date(match.sales_close_at).toLocaleString()}`
              : ''}
          </p>
        </div>
        <MatchStatusButton matchId={match.id} currentStatus={match.status} />
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Zone Pricing</h2>
        {!match.venue_id ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            No venue is set for this match, so there are no zones to price. Edit the
            match or create an away venue under Venues &amp; Gates.
          </p>
        ) : (zones ?? []).length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            This venue has no zones yet. Add zones under Venues &amp; Gates first.
          </p>
        ) : (
          <div className="panel table-wrap">
            <table className="table">
              <thead >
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
                    currency={tenant.currency}
                    initialPrice={priceByZone.get(zone.id) ?? null}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Seat Sales</h2>
          <p className="text-sm text-slate-500">
            Read-only live seat map with running revenue and profit for this match.
          </p>
        </div>
        <MatchSeatSales
          tenantId={tenant.id}
          matchId={match.id}
          hasVenue={Boolean(match.venue_id)}
        />
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Gate Assignments</h2>
          <p className="text-sm text-slate-500">
            Check-in staff can only scan at gates they are assigned to for this match.
          </p>
        </div>
        {!match.venue_id ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            No venue is set for this match, so there are no gates to assign.
          </p>
        ) : (
          <GateAssignments
            tenantId={tenant.id}
            matchId={match.id}
            staff={staffOptions}
            gates={gateOptions}
            assignments={(assignments ?? []).map((assignment) => ({
              staffId: assignment.staff_id,
              gateId: assignment.gate_id,
            }))}
          />
        )}
      </section>
    </main>
  );
}

import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CreateGateForm, CreateZoneForm, EditZoneForm } from './venue-forms';
import { SeatManager } from './seat-manager';

export default async function VenueDetailPage({
  params,
}: {
  params: Promise<{ slug: string; venueId: string }>;
}) {
  const { slug, venueId } = await params;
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

  const canManageVenues = Array.isArray(capabilities) && capabilities.includes('MANAGE_VENUES');
  const canManageGates = Array.isArray(capabilities) && capabilities.includes('MANAGE_GATES');

  if (!canManageVenues && !canManageGates) {
    redirect(`/club/${slug}`);
  }

  const [{ data: venue }, { data: zoneRows }, { data: seatCounts }] = await Promise.all([
    supabase
      .from('venues')
      .select('id, name, city, address, capacity')
      .eq('id', venueId)
      .eq('tenant_id', tenant.id)
      .maybeSingle(),
    supabase
      .from('zones')
      .select('id, name, code, zone_type, capacity, gates(id, name, code)')
      .eq('venue_id', venueId)
      .eq('tenant_id', tenant.id)
      .order('name'),
    supabase.rpc('seat_counts_by_zone', {
      p_tenant_id: tenant.id,
      p_venue_id: venueId,
    }),
  ]);

  if (!venue) notFound();

  const zones = zoneRows ?? [];
  const gates = zones.flatMap((zone) =>
    (zone.gates ?? []).map((gate) => ({ ...gate, zoneName: zone.name })),
  );
  const zoneOptions = zones.map((zone) => ({ id: zone.id, name: zone.name }));
  const seatCountByZone = new Map(
    (seatCounts ?? []).map((row) => [row.zone_id, Number(row.seat_count)]),
  );
  const activeCountByZone = new Map(
    (seatCounts ?? []).map((row) => [row.zone_id, Number(row.active_count)]),
  );
  const seatZoneOptions = zones.map((zone) => ({
    id: zone.id,
    name: zone.name,
    capacity: zone.capacity,
    seatCount: seatCountByZone.get(zone.id) ?? 0,
    activeCount: activeCountByZone.get(zone.id) ?? 0,
  }));

  return (
    <main className="space-y-6">
      <div>
        <Link href={`/club/${slug}/venues`} className="text-xs text-slate-500 hover:underline">
          ← Back to Venues
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">{venue.name}</h1>
        <p className="text-sm text-slate-500">
          {venue.city ?? 'No city'} · Capacity {venue.capacity?.toLocaleString() ?? '—'}
        </p>
      </div>

      {/* Zones Section */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Zones ({zones.length})</h2>
        {canManageVenues && <CreateZoneForm tenantId={tenant.id} venueId={venue.id} />}
        <div className="panel table-wrap">
          <table className="table">
            <thead >
              <tr>
                <th className="px-4 py-2 font-medium">Code</th>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Type</th>
                <th className="px-4 py-2 font-medium">Capacity</th>
                <th className="px-4 py-2 font-medium">Active seats</th>
                <th className="px-4 py-2 font-medium">Seats left</th>
                <th className="px-4 py-2 font-medium">Gates</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody >
              {zones.map((zone) => {
                const active = activeCountByZone.get(zone.id) ?? 0;
                const remaining = zone.capacity === null ? null : zone.capacity - active;
                return (
                  <tr key={zone.id}>
                    <td className="px-4 py-2 font-mono text-xs">{zone.code ?? '—'}</td>
                    <td className="px-4 py-2 font-medium">{zone.name}</td>
                    <td className="px-4 py-2 text-xs">{zone.zone_type}</td>
                    <td className="px-4 py-2">
                      {zone.capacity?.toLocaleString() ?? 'Unlimited'}
                    </td>
                    <td className="px-4 py-2">
                      {active.toLocaleString()}
                      {(seatCountByZone.get(zone.id) ?? 0) > active && (
                        <span className="ml-1 text-xs text-slate-400">
                          ({(seatCountByZone.get(zone.id) ?? 0).toLocaleString()} total)
                        </span>
                      )}
                    </td>
                    <td className={`px-4 py-2 ${remaining !== null && remaining < 0 ? 'font-medium text-red-600' : ''}`}>
                      {remaining === null
                        ? 'Unlimited'
                        : remaining >= 0
                          ? remaining.toLocaleString()
                          : `${Math.abs(remaining).toLocaleString()} over`}
                    </td>
                    <td className="px-4 py-2">{zone.gates?.length ?? 0}</td>
                    <td className="px-4 py-2">
                      {canManageVenues && (
                        <EditZoneForm
                          tenantId={tenant.id}
                          venueId={venue.id}
                          zone={{
                            id: zone.id,
                            name: zone.name,
                            code: zone.code,
                            zoneType: zone.zone_type,
                            capacity: zone.capacity,
                            activeSeatCount: active,
                          }}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
              {zones.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-3 text-sm text-slate-500">
                    No zones yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Seats Section */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Seat Inventory</h2>
        {canManageVenues && (
          <SeatManager tenantId={tenant.id} zones={seatZoneOptions} />
        )}
        {!canManageVenues && (
          <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
            Seat inventory is managed by staff with MANAGE_VENUES.
          </p>
        )}
      </section>

      {/* Gates Section */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Entry Gates ({gates.length})</h2>
        {canManageGates &&
          (zoneOptions.length > 0 ? (
            <CreateGateForm tenantId={tenant.id} zones={zoneOptions} />
          ) : (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              Create a zone before adding entry gates.
            </p>
          ))}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {gates.map((gate) => (
            <div key={gate.id} className="rounded-xl border border-slate-200 p-3">
              <div className="font-mono text-xs text-slate-500">{gate.code ?? '—'}</div>
              <div className="font-medium">{gate.name}</div>
              <div className="text-xs text-slate-500">{gate.zoneName}</div>
            </div>
          ))}
          {gates.length === 0 && (
            <p className="text-sm text-slate-500">No gates yet.</p>
          )}
        </div>
      </section>
    </main>
  );
}

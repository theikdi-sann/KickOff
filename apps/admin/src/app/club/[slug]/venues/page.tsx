import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CreateVenueForm } from './create-venue-form';

export default async function ClubVenuesPage({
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

  const canManageVenues = Array.isArray(capabilities) && capabilities.includes('MANAGE_VENUES');
  const canManageGates = Array.isArray(capabilities) && capabilities.includes('MANAGE_GATES');

  if (!canManageVenues && !canManageGates) {
    redirect(`/club/${slug}`);
  }

  // Gates belong to zones, not venues, so there is no `venues -> gates`
  // relationship to embed. Count zones on the venue and sum gate counts
  // per venue from the zone rows instead.
  const [{ data: venues }, { data: zoneStats }] = await Promise.all([
    supabase
      .from('venues')
      .select('id, name, city, capacity, is_home, is_default, zones(count)')
      .eq('tenant_id', tenant.id)
      .order('name'),
    supabase.from('zones').select('venue_id, gates(count)').eq('tenant_id', tenant.id),
  ]);

  const gateCountByVenueId = new Map<string, number>();
  for (const zone of zoneStats ?? []) {
    const gateCount = zone.gates[0]?.count ?? 0;
    gateCountByVenueId.set(
      zone.venue_id,
      (gateCountByVenueId.get(zone.venue_id) ?? 0) + gateCount,
    );
  }

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Venues &amp; Gates</h1>
        <p className="text-sm text-slate-500">
          Manage stadiums, seating zones, and entry gates for {tenant.name}.
        </p>
      </div>

      {canManageVenues && <CreateVenueForm tenantId={tenant.id} />}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Stadiums ({venues?.length ?? 0})</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(venues ?? []).map((venue) => {
            const zoneCount = venue.zones[0]?.count ?? 0;
            const gateCount = gateCountByVenueId.get(venue.id) ?? 0;

            return (
              <Link
                key={venue.id}
                href={`/club/${slug}/venues/${venue.id}`}
                className="block panel p-5 transition-colors hover:bg-slate-50"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{venue.name}</span>
                      {venue.is_home && (
                        <span className="rounded bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-800">
                          Home
                        </span>
                      )}
                      {venue.is_default && (
                        <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {venue.city ?? 'No city'} · Capacity {venue.capacity?.toLocaleString() ?? '—'}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-slate-600">Manage →</span>
                </div>
                <div className="mt-3 flex gap-3 text-xs text-slate-600">
                  <span className="rounded bg-slate-100 px-2 py-0.5">{zoneCount} Zones</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5">{gateCount} Gates</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
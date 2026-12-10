import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  CalendarDays,
  ReceiptText,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from '@/components/ui';
import { canViewClubOverview } from '@/lib/capabilities';
import { createClient } from '@/lib/supabase/server';

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

const orderTones: Record<string, 'success' | 'warning' | 'info' | 'neutral'> = {
  PAID: 'success',
  PENDING: 'warning',
  REFUNDED: 'info',
  PARTIALLY_REFUNDED: 'info',
  EXPIRED: 'neutral',
  CANCELLED: 'neutral',
};

export default async function ClubDashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id,name,slug,currency,primary_color')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) notFound();

  const { data: capabilities } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  const caps = Array.isArray(capabilities) ? capabilities : [];

  if (!canViewClubOverview(caps)) {
    const canScan = caps.includes('SCAN_TICKETS') || caps.includes('OVERRIDE_CHECKIN');
    redirect(canScan ? `/club/${slug}/checkin` : '/unauthorized');
  }

  const now = new Date().toISOString();
  const [{ data: nextMatches }, { data: orders }, { count: staffCount }, { count: venueCount }] =
    await Promise.all([
      supabase
        .from('matches')
        .select('id,opponent,competition,kick_off_at,status')
        .eq('tenant_id', tenant.id)
        .in('status', ['SCHEDULED', 'LIVE'])
        .gte('kick_off_at', now)
        .order('kick_off_at', { ascending: true })
        .limit(3),
      supabase
        .from('orders')
        .select('id,order_number,status,total,currency,created_at,fan:fans(profile:profiles(full_name,email))')
        .eq('tenant_id', tenant.id)
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('staff')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenant.id)
        .eq('employment_status', 'ACTIVE'),
      supabase
        .from('venues')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenant.id),
    ]);

  const recentOrders = orders ?? [];
  const paidOrders = recentOrders.filter((order) => order.status === 'PAID');
  const revenue = paidOrders.reduce((sum, order) => sum + Number(order.total), 0);
  const upcoming = nextMatches ?? [];
  const nextMatch = upcoming[0];

  return (
    <main className="space-y-6">
      <PageHeader
        title={`${tenant.name} dashboard`}
        description="Matchday performance, orders and team at a glance."
        actions={
          <Link href={`/club/${slug}/matches`} className="btn-primary">
            <CalendarDays className="h-4 w-4" />
            Manage matches
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Upcoming matches"
          value={upcoming.length}
          hint={nextMatch ? `Next: vs ${nextMatch.opponent}` : 'No fixture scheduled'}
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <StatCard
          label="Paid orders"
          value={paidOrders.length}
          hint={`${recentOrders.length} orders in the last 200`}
          icon={<ReceiptText className="h-4 w-4" />}
          tone="info"
        />
        <StatCard
          label="Revenue"
          value={formatMoney(revenue, tenant.currency)}
          hint="Paid orders only"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Team & venues"
          value={`${staffCount ?? 0} / ${venueCount ?? 0}`}
          hint="Active staff / stadiums"
          icon={<Users className="h-4 w-4" />}
          tone="neutral"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader
            title="Next fixture"
            action={
              <Link
                href={`/club/${slug}/matches`}
                className="text-sm font-semibold text-pitch hover:underline"
              >
                All matches
              </Link>
            }
          />
          <div className="p-5">
            {nextMatch ? (
              <div className="space-y-4">
                <div>
                  <p className="label">{nextMatch.competition}</p>
                  <p className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                    {tenant.name} <span className="font-normal text-slate-400">vs</span>{' '}
                    {nextMatch.opponent}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {new Date(nextMatch.kick_off_at).toLocaleString()}
                  </p>
                </div>
                <Badge tone={nextMatch.status === 'LIVE' ? 'danger' : 'success'}>
                  {nextMatch.status}
                </Badge>
                <Link href={`/club/${slug}/matches`} className="btn-ghost w-full">
                  Open match
                </Link>
              </div>
            ) : (
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title="No upcoming fixture"
                description="Create a match to start selling tickets."
                action={
                  <Link href={`/club/${slug}/matches`} className="btn-primary">
                    Create match
                  </Link>
                }
              />
            )}
          </div>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader
            title="Recent orders"
            description="Latest ticket purchases."
            action={
              <Link
                href={`/club/${slug}/orders`}
                className="text-sm font-semibold text-pitch hover:underline"
              >
                View all
              </Link>
            }
          />
          {recentOrders.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<ReceiptText className="h-5 w-5" />}
                title="No orders yet"
                description="Orders will appear after the first sale."
              />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Status</th>
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.slice(0, 5).map((order) => {
                    const fan = Array.isArray(order.fan) ? order.fan[0] : order.fan;
                    const profile = fan && !Array.isArray(fan.profile) ? fan.profile : null;

                    return (
                      <tr key={order.id}>
                        <td>
                          <p className="font-semibold text-slate-900">{order.order_number}</p>
                          <p className="text-xs text-slate-500">
                            {profile?.full_name ?? profile?.email ?? 'Fan'} ·{' '}
                            {new Date(order.created_at).toLocaleDateString()}
                          </p>
                        </td>
                        <td>
                          <Badge tone={orderTones[order.status] ?? 'neutral'}>{order.status}</Badge>
                        </td>
                        <td className="text-right font-semibold text-slate-900">
                          {formatMoney(Number(order.total), order.currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}

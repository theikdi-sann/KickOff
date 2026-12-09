import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const statusStyles: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  PAID: 'bg-green-100 text-green-800',
  EXPIRED: 'bg-slate-200 text-slate-700',
  CANCELLED: 'bg-slate-200 text-slate-700',
  REFUNDED: 'bg-blue-100 text-blue-800',
  PARTIALLY_REFUNDED: 'bg-blue-100 text-blue-800',
};

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

export default async function ClubOrdersPage({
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

  if (!Array.isArray(capabilities) || !capabilities.includes('VIEW_ORDERS')) {
    redirect(`/club/${slug}`);
  }

  const { data: orders } = await supabase
    .from('orders')
    .select(
      'id, order_number, status, currency, total, created_at, fan:fans(id, profile:profiles(full_name, email)), tickets(count)',
    )
    .eq('tenant_id', tenant.id)
    .order('created_at', { ascending: false })
    .limit(200);

  return (
    <main className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Orders</h1>
        <p className="text-sm text-slate-500">Ticket orders for {tenant.name}.</p>
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Recent orders ({orders?.length ?? 0})</h2>
        <div className="panel table-wrap">
          <table className="table">
            <thead >
              <tr>
                <th className="px-4 py-2 font-medium">Order</th>
                <th className="px-4 py-2 font-medium">Fan</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Tickets</th>
                <th className="px-4 py-2 font-medium">Total</th>
                <th className="px-4 py-2 font-medium">Created</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody >
              {(orders ?? []).map((order) => {
                const fan = Array.isArray(order.fan) ? order.fan[0] : order.fan;
                const profile = fan
                  ? Array.isArray(fan.profile)
                    ? fan.profile[0]
                    : fan.profile
                  : null;
                const ticketCount = order.tickets[0]?.count ?? 0;

                return (
                  <tr key={order.id}>
                    <td className="px-4 py-2 font-mono text-xs">{order.order_number}</td>
                    <td className="px-4 py-2">
                      <div className="font-medium">{profile?.full_name ?? '—'}</div>
                      <div className="text-xs text-slate-500">{profile?.email ?? ''}</div>
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          statusStyles[order.status] ?? 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-slate-600">{ticketCount}</td>
                    <td className="px-4 py-2 text-slate-600">
                      {formatMoney(order.total, order.currency)}
                    </td>
                    <td className="px-4 py-2 text-slate-600">
                      {new Date(order.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <Link
                        href={`/club/${slug}/orders/${order.id}`}
                        className="text-xs font-medium underline"
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {(orders ?? []).length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-3 text-sm text-slate-500">
                    No orders yet.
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

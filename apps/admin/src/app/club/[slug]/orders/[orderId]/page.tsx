import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { RefundOrderForm } from './refund-order-form';

const statusStyles: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  PAID: 'bg-green-100 text-green-800',
  EXPIRED: 'bg-neutral-200 text-neutral-700',
  CANCELLED: 'bg-neutral-200 text-neutral-700',
  REFUNDED: 'bg-blue-100 text-blue-800',
  PARTIALLY_REFUNDED: 'bg-blue-100 text-blue-800',
  SUCCEEDED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
  CANCELED: 'bg-neutral-200 text-neutral-700',
  HELD: 'bg-amber-100 text-amber-800',
  VALID: 'bg-green-100 text-green-800',
  CHECKED_IN: 'bg-blue-100 text-blue-800',
};

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

function first<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ slug: string; orderId: string }>;
}) {
  const { slug, orderId } = await params;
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

  const { data: order } = await supabase
    .from('orders')
    .select(
      `id, order_number, status, currency, subtotal, platform_fee, total, created_at, paid_at, expires_at,
       fan:fans(id, profile:profiles(full_name, email, phone)),
       tickets(id, price, status, qr_token, checked_in_at,
         seat:seats(row_label, seat_number, seat_label, zone:zones(name, code)),
         match:matches(id, competition, opponent, is_home_game, kick_off_at),
         gate:gates(name, code)
       )`,
    )
    .eq('id', orderId)
    .eq('tenant_id', tenant.id)
    .maybeSingle();

  if (!order) notFound();

  const canRefund = Array.isArray(capabilities) && capabilities.includes('REFUND_ORDERS');

  const { data: refunds } = await supabase
    .from('order_refunds')
    .select('id,stripe_refund_id,amount,currency,status,reason,created_at')
    .eq('tenant_id', tenant.id)
    .eq('order_id', order.id)
    .order('created_at', { ascending: false });

  const fan = first(order.fan);
  const profile = fan ? first(fan.profile) : null;
  const tickets = order.tickets ?? [];

  return (
    <main className="space-y-8">
      <div>
        <Link href={`/club/${slug}/orders`} className="text-xs text-neutral-500 hover:underline">
          ← Back to Orders
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{order.order_number}</h1>
          <span
            className={`rounded px-2 py-0.5 text-xs font-medium ${
              statusStyles[order.status] ?? 'bg-neutral-100 text-neutral-700'
            }`}
          >
            {order.status}
          </span>
        </div>
        <p className="text-sm text-neutral-600">
          {profile?.full_name ?? 'Unknown fan'}
          {profile?.email ? ` · ${profile.email}` : ''}
          {profile?.phone ? ` · ${profile.phone}` : ''}
        </p>
      </div>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Subtotal</div>
          <div className="font-medium">{formatMoney(order.subtotal, order.currency)}</div>
        </div>
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Platform fee</div>
          <div className="font-medium">{formatMoney(order.platform_fee, order.currency)}</div>
        </div>
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Total</div>
          <div className="font-medium">{formatMoney(order.total, order.currency)}</div>
        </div>
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Created</div>
          <div className="font-medium">{new Date(order.created_at).toLocaleString()}</div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Tickets ({tickets.length})</h2>
        <div className="overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-neutral-50">
              <tr>
                <th className="px-4 py-2 font-medium">Match</th>
                <th className="px-4 py-2 font-medium">Seat</th>
                <th className="px-4 py-2 font-medium">Price</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Checked in</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tickets.map((ticket) => {
                const seat = first(ticket.seat);
                const zone = seat ? first(seat.zone) : null;
                const match = first(ticket.match);
                const gate = first(ticket.gate);
                const seatLabel = seat
                  ? `${zone?.name ?? 'Zone'} · ${seat.seat_label || `${seat.row_label}-${seat.seat_number}`}`
                  : '—';

                return (
                  <tr key={ticket.id}>
                    <td className="px-4 py-2">
                      <div className="font-medium">
                        {match ? `${match.is_home_game ? 'vs' : '@'} ${match.opponent}` : '—'}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {match
                          ? `${match.competition} · ${new Date(match.kick_off_at).toLocaleString()}`
                          : ''}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-neutral-600">{seatLabel}</td>
                    <td className="px-4 py-2 text-neutral-600">
                      {formatMoney(ticket.price, order.currency)}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          statusStyles[ticket.status] ?? 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs text-neutral-600">
                      {ticket.checked_in_at
                        ? `${new Date(ticket.checked_in_at).toLocaleString()}${
                            gate ? ` · ${gate.code ?? gate.name}` : ''
                          }`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
              {tickets.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-3 text-sm text-neutral-500">
                    No tickets on this order.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {(refunds?.length ?? 0) > 0 ? (
        <section className="space-y-3">
          <h2 className="text-lg font-medium">Refunds</h2>
          <div className="overflow-x-auto rounded border">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-neutral-50">
                <tr>
                  <th className="px-4 py-2 font-medium">Refund</th>
                  <th className="px-4 py-2 font-medium">Amount</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Reason</th>
                  <th className="px-4 py-2 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(refunds ?? []).map((refund) => (
                  <tr key={refund.id}>
                    <td className="px-4 py-2 font-mono text-xs">{refund.stripe_refund_id}</td>
                    <td className="px-4 py-2 text-neutral-600">
                      {formatMoney(refund.amount, refund.currency)}
                    </td>
                    <td className="px-4 py-2">
                      <span
                        className={`rounded px-2 py-0.5 text-xs font-medium ${
                          statusStyles[refund.status] ?? 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        {refund.status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-xs text-neutral-600">
                      {refund.reason ?? '—'}
                    </td>
                    <td className="px-4 py-2 text-xs text-neutral-600">
                      {new Date(refund.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {canRefund && order.status === 'PAID' ? (
        <RefundOrderForm
          orderId={order.id}
          orderNumber={order.order_number}
          amountLabel={formatMoney(order.total, order.currency)}
        />
      ) : null}
    </main>
  );
}

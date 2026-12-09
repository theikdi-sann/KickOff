'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

interface RefundResponse {
  refundId: string;
  refundStatus: string;
  amount: number;
  currency: string;
  orderStatus: string | null;
  recorded: boolean;
}

export function RefundOrderForm({
  orderId,
  orderNumber,
  amountLabel,
}: {
  orderId: string;
  orderNumber: string;
  amountLabel: string;
}) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refund() {
    const confirmed = window.confirm(
      `Refund ${amountLabel} for ${orderNumber}? This debits the club's Stripe balance and releases the seats.`,
    );
    if (!confirmed) return;

    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const supabase = createClient();
      const { data, error: invokeError } = await supabase.functions.invoke<RefundResponse>(
        'refund-order',
        {
          body: { orderId, reason: reason.trim() || undefined },
        },
      );

      if (invokeError) {
        const response = (invokeError as { context?: Response }).context;
        const body = response
          ? ((await response.json().catch(() => null)) as { error?: string } | null)
          : null;
        throw new Error(body?.error ?? invokeError.message);
      }

      const status = data?.refundStatus ?? 'submitted';
      if (status === 'SUCCEEDED') {
        setMessage(
          `Refund succeeded. ${
            data?.recorded ? 'Order and tickets updated.' : 'The Stripe webhook will finish the update.'
          }`,
        );
      } else if (status === 'PENDING') {
        setMessage(
          'Refund submitted. Stripe emailed the customer to collect their bank details. The order stays PAID until the refund completes.',
        );
      } else if (status === 'FAILED' || status === 'CANCELED') {
        setMessage(`Refund ${status.toLowerCase()}. The order was not changed.`);
      } else {
        setMessage(`Refund ${status}.`);
      }
      setReason('');
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not issue the refund.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 rounded border border-red-200 p-5">
      <div>
        <h2 className="text-lg font-medium">Refund</h2>
        <p className="text-sm text-neutral-600">
          Full refund of {amountLabel}. The money comes out of the club&apos;s Stripe balance.
          Tickets become REFUNDED and the seats are released.
        </p>
      </div>

      <label className="block text-sm">
        <span className="mb-1 block text-xs text-neutral-500">Reason (optional)</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={500}
          className="w-full rounded border px-3 py-2 text-sm"
          placeholder="e.g. match postponed, supporter request"
        />
      </label>

      <button
        type="button"
        onClick={refund}
        disabled={loading}
        className="rounded bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {loading ? 'Refunding…' : 'Refund full order'}
      </button>

      {message ? <p className="text-sm text-green-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}

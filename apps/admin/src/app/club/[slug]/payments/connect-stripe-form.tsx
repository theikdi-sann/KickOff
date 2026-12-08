'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

interface ConnectOnboardResponse {
  accountId: string;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  onboardingUrl: string | null;
}

export function ConnectStripeForm({ tenantId, ready }: { tenantId: string; ready: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function start() {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const supabase = createClient();
      const { data, error: invokeError } = await supabase.functions.invoke<ConnectOnboardResponse>(
        'connect-onboard',
        { body: { tenantId } },
      );

      if (invokeError) {
        const response = (invokeError as { context?: Response }).context;
        const body = response
          ? ((await response.json().catch(() => null)) as { error?: string } | null)
          : null;
        throw new Error(body?.error ?? invokeError.message);
      }

      if (data?.onboardingUrl) {
        window.location.assign(data.onboardingUrl);
        return;
      }

      if (data?.chargesEnabled) {
        setMessage('Stripe is ready. This club can accept ticket payments.');
      } else {
        setMessage('Stripe status refreshed. Onboarding is still incomplete.');
      }
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not start Stripe onboarding.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={start}
        disabled={loading}
        className="rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        {loading
          ? 'Contacting Stripe…'
          : ready
            ? 'Refresh Stripe status'
            : 'Connect Stripe account'}
      </button>
      {message ? <p className="text-sm text-green-700">{message}</p> : null}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <p className="text-xs text-neutral-500">
        Onboarding opens Stripe&apos;s hosted flow in this tab. The club can finish KYC and
        bank details there.
      </p>
    </div>
  );
}

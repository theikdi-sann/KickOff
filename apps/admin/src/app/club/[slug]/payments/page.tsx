import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { ConnectStripeForm } from './connect-stripe-form';

function statusBadge(enabled: boolean) {
  return enabled
    ? 'bg-green-100 text-green-800'
    : 'bg-amber-100 text-amber-800';
}

export default async function ClubPaymentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ stripe?: string }>;
}) {
  const { slug } = await params;
  const { stripe } = await searchParams;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from('tenants')
    .select(
      'id,name,slug,contact_email,currency,stripe_account_id,stripe_account_type,stripe_charges_enabled,stripe_payouts_enabled,stripe_details_submitted,stripe_onboarded_at,application_fee_bps',
    )
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) notFound();

  const { data: capabilities } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  if (!Array.isArray(capabilities) || !capabilities.includes('MANAGE_PAYMENTS')) {
    redirect(`/club/${slug}`);
  }

  const connected = Boolean(tenant.stripe_account_id);
  const ready = Boolean(tenant.stripe_charges_enabled);

  return (
    <main className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Payments</h1>
        <p className="text-sm text-neutral-600">
          Connect {tenant.name} to Stripe. Ticket sales settle directly into the club&apos;s
          Stripe account.
        </p>
      </div>

      {stripe === 'return' || stripe === 'refresh' ? (
        <div className="rounded border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          {stripe === 'return'
            ? 'Returned from Stripe. Refresh the status below to check whether the club is ready to accept payments.'
            : 'The Stripe onboarding link expired. Start onboarding again below.'}
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Charges</div>
          <span
            className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-medium ${statusBadge(
              ready,
            )}`}
          >
            {ready ? 'ENABLED' : 'NOT READY'}
          </span>
        </div>
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Payouts</div>
          <span
            className={`mt-1 inline-block rounded px-2 py-0.5 text-xs font-medium ${statusBadge(
              Boolean(tenant.stripe_payouts_enabled),
            )}`}
          >
            {tenant.stripe_payouts_enabled ? 'ENABLED' : 'PENDING'}
          </span>
        </div>
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Details</div>
          <div className="mt-1 text-sm font-medium">
            {tenant.stripe_details_submitted ? 'Submitted' : 'Incomplete'}
          </div>
        </div>
        <div className="rounded border p-4">
          <div className="text-xs text-neutral-500">Platform fee</div>
          <div className="mt-1 text-sm font-medium">{tenant.application_fee_bps} bps</div>
        </div>
      </section>

      <section className="space-y-3 rounded border p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">Stripe account</h2>
          {connected ? (
            <a
              href="https://dashboard.stripe.com/"
              target="_blank"
              rel="noreferrer"
              className="text-sm font-medium underline"
            >
              Open Stripe dashboard ↗
            </a>
          ) : null}
        </div>
        {connected ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-neutral-500">Account ID</dt>
              <dd className="font-mono text-xs">{tenant.stripe_account_id}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Type</dt>
              <dd className="uppercase">{tenant.stripe_account_type ?? 'standard'}</dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Onboarded</dt>
              <dd>
                {tenant.stripe_onboarded_at
                  ? new Date(tenant.stripe_onboarded_at).toLocaleString()
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-neutral-500">Currency</dt>
              <dd>{tenant.currency}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-sm text-neutral-600">
            This club has not connected Stripe yet. Fans cannot pay until charges are enabled.
          </p>
        )}

        <ConnectStripeForm tenantId={tenant.id} ready={ready} />
      </section>

      <section className="rounded border p-5 text-sm text-neutral-600">
        <h2 className="text-lg font-medium text-neutral-900">Money &amp; refunds</h2>
        <p className="mt-2">
          Sales are direct charges on the club&apos;s Stripe account. The club sees gross
          sales, fees, refunds and payouts in its own Stripe dashboard. Refunds issued from
          this console are debited from the club&apos;s Stripe balance.
        </p>
        <p className="mt-2">
          The platform fee is set in basis points and collected automatically on each paid
          order.
        </p>
      </section>
    </main>
  );
}

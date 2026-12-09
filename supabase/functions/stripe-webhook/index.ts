import type Stripe from 'stripe';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { log } from '../_shared/log.ts';
import { notifyOrderEvent } from '../_shared/push.ts';
import { stripe, stripeCryptoProvider, stripeWebhookSecret } from '../_shared/stripe.ts';
import { createAdminClient } from '../_shared/supabase.ts';

type RefundStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';

function toRefundStatus(status: Stripe.Refund['status']): RefundStatus {
  switch (status) {
    case 'succeeded':
      return 'SUCCEEDED';
    case 'failed':
      return 'FAILED';
    case 'canceled':
      return 'CANCELED';
    default:
      return 'PENDING';
  }
}

function idOf(
  value: string | { id: string } | null | undefined,
): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

/** Keep the tenant's Connect readiness flags in sync. */
async function syncConnectAccount(account: Stripe.Account) {
  const admin = createAdminClient();
  const { data: tenant, error } = await admin
    .from('tenants')
    .select('id,stripe_charges_enabled')
    .eq('stripe_account_id', account.id)
    .maybeSingle();

  if (error) {
    log.error('stripe-webhook: tenant lookup for account failed', error);
    return;
  }

  if (!tenant) {
    log.warn('stripe-webhook: account.updated for an unknown connected account', {
      accountId: account.id,
    });
    return;
  }

  const chargesEnabled = Boolean(account.charges_enabled);
  const { error: updateError } = await admin
    .from('tenants')
    .update({
      stripe_account_type: account.type ?? 'standard',
      stripe_charges_enabled: chargesEnabled,
      stripe_payouts_enabled: Boolean(account.payouts_enabled),
      stripe_details_submitted: Boolean(account.details_submitted),
      ...(chargesEnabled && !tenant.stripe_charges_enabled
        ? { stripe_onboarded_at: new Date().toISOString() }
        : {}),
    })
    .eq('id', tenant.id);

  if (updateError) {
    log.error('stripe-webhook: failed to sync connected account', updateError);
  }
}

/**
 * Record a refund event for the order that owns the PaymentIntent.
 *
 * Works for both direct charges (connect events carry `event.account`) and the
 * older platform-account intents, so a locally refunded legacy order still
 * settles.
 */
async function settleRefund(params: {
  paymentIntentId: string;
  stripeAccount: string | undefined;
  refundId: string;
  amountMinor: number;
  currency: string;
  status: RefundStatus;
  reason: string | null;
}) {
  const admin = createAdminClient();
  const intent = await stripe!.paymentIntents.retrieve(
    params.paymentIntentId,
    {},
    params.stripeAccount ? { stripeAccount: params.stripeAccount } : {},
  );

  const tenantId = intent.metadata?.tenant_id;
  const orderId = intent.metadata?.order_id;

  if (!tenantId || !orderId) {
    log.warn('stripe-webhook: refund for an intent without order metadata', {
      paymentIntentId: params.paymentIntentId,
    });
    return;
  }

  if (params.stripeAccount) {
    const { data: tenant } = await admin
      .from('tenants')
      .select('stripe_account_id')
      .eq('id', tenantId)
      .maybeSingle();

    if (tenant?.stripe_account_id && tenant.stripe_account_id !== params.stripeAccount) {
      log.error('stripe-webhook: refund account does not match the order club', {
        orderId,
        eventAccount: params.stripeAccount,
      });
      return;
    }
  }

  const { data, error } = await admin.rpc('record_order_refund', {
    p_tenant_id: tenantId,
    p_order_id: orderId,
    p_stripe_refund_id: params.refundId,
    p_payment_intent_id: params.paymentIntentId,
    p_amount: params.amountMinor / 100,
    p_currency: params.currency.toLowerCase(),
    p_status: params.status,
    p_reason: params.reason,
  });

  if (error) {
    // A deleted/local test order will never appear again; acknowledge instead
    // of asking Stripe to retry forever.
    if (error.code === 'P0002') {
      log.warn('stripe-webhook: refund for an order that no longer exists', { orderId });
      return;
    }
    log.error('stripe-webhook: record_order_refund failed', { orderId, error });
    throw new Error('Failed to record refund');
  }

  const settled = Array.isArray(data) ? data[0] : data;
  log.info('stripe-webhook: refund recorded', {
    orderId,
    refundId: params.refundId,
    status: settled?.order_status,
    refundedTotal: settled?.refunded_total,
  });

  if (params.status === 'SUCCEEDED') {
    try {
      await notifyOrderEvent({
        tenantId,
        orderId,
        event: 'refund',
        refundId: params.refundId,
      });
    } catch (pushError) {
      log.warn('stripe-webhook: refund notification failed', pushError);
    }
  }
}

/**
 * Stripe webhook. Verifies the signature, then settles payments, Connect
 * account readiness and refunds through service-role-only RPCs.
 *
 * JWT verification is disabled for this function in `supabase/config.toml`:
 * Stripe authenticates with its signature, not a Supabase token.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  if (!stripe || !stripeWebhookSecret) {
    log.error('stripe-webhook: STRIPE_SECRET_KEY / STRIPE_WEBHOOK_SECRET is not set');
    return errorResponse('Webhook is not configured', 500);
  }

  const signature = req.headers.get('Stripe-Signature');
  if (!signature) {
    return errorResponse('Missing Stripe-Signature header', 400);
  }

  const payload = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      payload,
      signature,
      stripeWebhookSecret,
      undefined,
      stripeCryptoProvider,
    );
  } catch (err) {
    log.error('stripe-webhook: signature verification failed', err);
    return errorResponse('Invalid signature', 400);
  }

  try {
    switch (event.type) {
      case 'account.updated': {
        await syncConnectAccount(event.data.object as Stripe.Account);
        return jsonResponse({ received: true });
      }

      case 'payment_intent.succeeded': {
        const intent = event.data.object as Stripe.PaymentIntent;
        const tenantId = intent.metadata?.tenant_id;
        const orderId = intent.metadata?.order_id;

        if (!tenantId || !orderId) {
          log.warn('stripe-webhook: payment_intent.succeeded missing order metadata', {
            paymentIntentId: intent.id,
          });
          return jsonResponse({ received: true });
        }

        const admin = createAdminClient();

        if (event.account) {
          const { data: tenant } = await admin
            .from('tenants')
            .select('stripe_account_id')
            .eq('id', tenantId)
            .maybeSingle();

          if (tenant?.stripe_account_id && tenant.stripe_account_id !== event.account) {
            log.error('stripe-webhook: payment account does not match the order club', {
              orderId,
              eventAccount: event.account,
            });
            return jsonResponse({ received: true });
          }
        }

        const { data, error } = await admin.rpc('confirm_order_paid', {
          p_tenant_id: tenantId,
          p_order_id: orderId,
          p_payment_intent_id: intent.id,
        });

        if (error) {
          log.error('stripe-webhook: confirm_order_paid failed', { orderId, error });
          return errorResponse('Failed to settle order', 500);
        }

        const settled = Array.isArray(data) ? data[0] : data;
        log.info('stripe-webhook: order settled', {
          orderId,
          status: settled?.order_status,
          tickets: settled?.ticket_count,
        });

        try {
          await notifyOrderEvent({ tenantId, orderId, event: 'paid' });
        } catch (pushError) {
          log.warn('stripe-webhook: paid notification failed', pushError);
        }

        return jsonResponse({ received: true });
      }

      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const paymentIntentId = idOf(charge.payment_intent);
        let refund = charge.refunds?.data?.[0];

        // Some event payloads omit the expanded refunds list; fetch the latest
        // refund so dashboard-initiated refunds still settle here.
        if (!refund && charge.id) {
          const refunds = await stripe.refunds.list(
            { charge: charge.id, limit: 1 },
            event.account ? { stripeAccount: event.account } : {},
          );
          refund = refunds.data[0];
        }

        if (!paymentIntentId || !refund) {
          log.warn('stripe-webhook: charge.refunded without a payment intent/refund');
          return jsonResponse({ received: true });
        }

        await settleRefund({
          paymentIntentId,
          stripeAccount: event.account,
          refundId: refund.id,
          amountMinor: refund.amount,
          currency: refund.currency,
          reason: refund.reason ?? null,
          status: toRefundStatus(refund.status),
        });

        return jsonResponse({ received: true });
      }

      case 'refund.updated': {
        const refund = event.data.object as Stripe.Refund;
        const paymentIntentId = idOf(refund.payment_intent);

        if (!paymentIntentId) {
          log.warn('stripe-webhook: refund.updated without a payment intent');
          return jsonResponse({ received: true });
        }

        await settleRefund({
          paymentIntentId,
          stripeAccount: event.account,
          refundId: refund.id,
          amountMinor: refund.amount,
          currency: refund.currency,
          status: toRefundStatus(refund.status),
          reason: refund.reason ?? null,
        });

        return jsonResponse({ received: true });
      }

      default:
        return jsonResponse({ received: true });
    }
  } catch (err) {
    // A 500 asks Stripe to retry. Every settlement RPC is idempotent.
    log.error('stripe-webhook: event handling failed', {
      eventType: event.type,
      error: String(err),
    });
    return errorResponse('Webhook handling failed', 500);
  }
});

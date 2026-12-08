import type Stripe from 'stripe';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { log } from '../_shared/log.ts';
import { stripe, stripeCryptoProvider, stripeWebhookSecret } from '../_shared/stripe.ts';
import { createAdminClient } from '../_shared/supabase.ts';

/**
 * Stripe webhook. Verifies the signature, then settles the order through the
 * service-role-only `confirm_order_paid` RPC (idempotent on order status).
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

  if (event.type !== 'payment_intent.succeeded') {
    return jsonResponse({ received: true });
  }

  const intent = event.data.object as Stripe.PaymentIntent;
  const tenantId = intent.metadata?.tenant_id;
  const orderId = intent.metadata?.order_id;

  if (!tenantId || !orderId) {
    // A succeeded intent we did not create: acknowledge so Stripe stops
    // retrying, but leave a trail for investigation.
    log.warn('stripe-webhook: payment_intent.succeeded missing order metadata', {
      paymentIntentId: intent.id,
    });
    return jsonResponse({ received: true });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('confirm_order_paid', {
    p_tenant_id: tenantId,
    p_order_id: orderId,
    p_payment_intent_id: intent.id,
  });

  if (error) {
    // Return 500 so Stripe retries transient database failures. The RPC is
    // idempotent, so a duplicate delivery is safe.
    log.error('stripe-webhook: confirm_order_paid failed', {
      orderId,
      error,
    });
    return errorResponse('Failed to settle order', 500);
  }

  const settled = Array.isArray(data) ? data[0] : data;
  log.info('stripe-webhook: order settled', {
    orderId,
    status: settled?.order_status,
    tickets: settled?.ticket_count,
  });

  return jsonResponse({ received: true });
});

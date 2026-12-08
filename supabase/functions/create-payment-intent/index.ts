import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { CreatePaymentIntentInputSchema } from '../_shared/dto/create-payment-intent.ts';
import { log } from '../_shared/log.ts';
import { stripe } from '../_shared/stripe.ts';
import { createAdminClient, createUserClient, getAuthenticatedUser } from '../_shared/supabase.ts';

/**
 * Creates (or reuses) the Stripe PaymentIntent for the caller's PENDING order
 * hold and returns its client secret for PaymentSheet.
 *
 * The order is loaded through `fan_order_for_payment`, which enforces ownership
 * and lazily expires lapsed holds; the PaymentIntent is then bound to the order
 * with the service-role-only `attach_payment_intent`.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  if (!stripe) {
    log.error('create-payment-intent: STRIPE_SECRET_KEY is not set');
    return errorResponse('Payment is not configured', 500);
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('Unauthorized', 401);
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse('Invalid JSON body', 400);
  }

  const parsed = CreatePaymentIntentInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse('Validation failed', 400, parsed.error.flatten().fieldErrors);
  }

  const userClient = createUserClient(req.headers.get('Authorization'));
  if (!userClient) {
    return errorResponse('Unauthorized', 401);
  }

  const { data: orderRows, error: orderError } = await userClient.rpc('fan_order_for_payment', {
    p_order_id: parsed.data.orderId,
  });

  if (orderError) {
    if (orderError.code === 'P0002') {
      return errorResponse('Order not found', 404);
    }
    log.error('fan_order_for_payment error:', orderError);
    return errorResponse('Failed to load order', 500);
  }

  const order = Array.isArray(orderRows) ? orderRows[0] : orderRows;
  if (!order) {
    return errorResponse('Order not found', 404);
  }

  if (order.status !== 'PENDING') {
    if (order.status === 'PAID') {
      return errorResponse('Order is already paid', 409);
    }
    return errorResponse(
      `Order is ${String(order.status).toLowerCase()} and can no longer be paid`,
      409,
    );
  }

  const admin = createAdminClient();
  const { data: tenant, error: tenantError } = await admin
    .from('tenants')
    .select('id,name,currency,stripe_account_id,stripe_charges_enabled,application_fee_bps')
    .eq('id', order.tenant_id)
    .maybeSingle();

  if (tenantError) {
    log.error('create-payment-intent: tenant lookup failed', tenantError);
    return errorResponse('Failed to load club payment settings', 500);
  }

  if (!tenant?.stripe_account_id) {
    return errorResponse('This club has not connected Stripe yet', 409);
  }

  if (!tenant.stripe_charges_enabled) {
    return errorResponse('This club cannot accept payments yet', 409);
  }

  const stripeAccountId = String(tenant.stripe_account_id);
  const amount = Math.round(Number(order.total) * 100);
  if (!Number.isFinite(amount) || amount <= 0) {
    log.error('create-payment-intent: invalid order total', {
      orderId: order.order_id,
      total: order.total,
    });
    return errorResponse('Order total is invalid', 422);
  }

  const feeBps = Number(tenant.application_fee_bps ?? 0);
  const rawFee = Number.isFinite(feeBps)
    ? Math.round((amount * Math.min(Math.max(feeBps, 0), 10_000)) / 10_000)
    : 0;
  // Stripe requires the application fee to be strictly less than the charge.
  const applicationFee = Math.min(rawFee, Math.max(amount - 1, 0));

  const currency = String(order.currency).toLowerCase();
  const metadata = {
    tenant_id: String(order.tenant_id),
    order_id: String(order.order_id),
    order_number: String(order.order_number),
    fan_id: String(order.fan_id),
  };
  const requestOptions = { stripeAccount: stripeAccountId };

  try {
    let intent: Awaited<ReturnType<typeof stripe.paymentIntents.retrieve>> | null = null;
    let recreated = false;

    if (order.stripe_payment_intent_id) {
      try {
        intent = await stripe.paymentIntents.retrieve(
          String(order.stripe_payment_intent_id),
          {},
          requestOptions,
        );
      } catch (retrieveError) {
        log.warn('create-payment-intent: stored intent could not be retrieved', {
          orderId: order.order_id,
          error: String(retrieveError),
        });
        recreated = true;
      }
    }

    // A cancelled intent is replaced rather than reused.
    if (intent && intent.status === 'canceled') {
      intent = null;
      recreated = true;
    }

    if (intent && intent.status === 'succeeded') {
      return errorResponse('Order is already paid', 409);
    }

    if (!intent) {
      intent = await stripe.paymentIntents.create(
        {
          amount,
          currency,
          automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
          ...(applicationFee > 0 ? { application_fee_amount: applicationFee } : {}),
          metadata,
          description: `KickOff ${order.order_number}`,
          receipt_email: user.email ?? undefined,
        },
        {
          stripeAccount: stripeAccountId,
          idempotencyKey: recreated
            ? `order:${order.order_id}:recreate`
            : `order:${order.order_id}`,
        },
      );
    }

    if (!intent.client_secret) {
      log.error('create-payment-intent: intent has no client secret', {
        orderId: order.order_id,
        paymentIntentId: intent.id,
      });
      return errorResponse('Failed to prepare payment', 500);
    }

    if (String(order.stripe_payment_intent_id ?? '') !== intent.id) {
      const { error: attachError } = await admin.rpc('attach_payment_intent', {
        p_order_id: order.order_id,
        p_payment_intent_id: intent.id,
      });

      if (attachError) {
        log.error('attach_payment_intent error:', attachError);
        return errorResponse('Failed to record payment intent', 500);
      }
    }

    return jsonResponse({
      paymentIntentId: intent.id,
      clientSecret: intent.client_secret,
      stripeAccountId,
      amount,
      currency,
      applicationFee,
      orderNumber: order.order_number,
      expiresAt: order.expires_at,
    });
  } catch (err) {
    // A stored intent that Stripe can no longer load should not brick checkout:
    // fall through to creating a fresh intent on the next call.
    log.error('create-payment-intent: Stripe request failed', err);
    return errorResponse('Payment provider error', 502);
  }
});

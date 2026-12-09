import type Stripe from 'stripe';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { RefundOrderInputSchema } from '../_shared/dto/refund-order.ts';
import { log } from '../_shared/log.ts';
import { stripe } from '../_shared/stripe.ts';
import { createAdminClient, createUserClient, getAuthenticatedUser } from '../_shared/supabase.ts';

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

/**
 * Full-order refund for a paid order.
 *
 * The refund is created on the club's connected account, so it debits the
 * club's Stripe balance. The database row/order state is settled immediately
 * and again by the `charge.refunded` webhook (idempotent).
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  if (!stripe) {
    log.error('refund-order: STRIPE_SECRET_KEY is not set');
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

  const parsed = RefundOrderInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse('Validation failed', 400, parsed.error.flatten().fieldErrors);
  }

  const userClient = createUserClient(req.headers.get('Authorization'));
  if (!userClient) {
    return errorResponse('Unauthorized', 401);
  }

  const admin = createAdminClient();
  const { data: order, error: orderError } = await admin
    .from('orders')
    .select(
      'id,order_number,tenant_id,status,currency,subtotal,total,stripe_payment_intent_id,fan_id',
    )
    .eq('id', parsed.data.orderId)
    .maybeSingle();

  if (orderError) {
    log.error('refund-order: order lookup failed', orderError);
    return errorResponse('Failed to load order', 500);
  }

  if (!order) {
    return errorResponse('Order not found', 404);
  }

  const { data: capabilities, error: capabilityError } = await userClient.rpc(
    'get_my_tenant_capabilities',
    { p_tenant_id: order.tenant_id },
  );

  if (capabilityError) {
    log.error('refund-order: capability lookup failed', capabilityError);
    return errorResponse('Failed to check permissions', 500);
  }

  if (!Array.isArray(capabilities) || !capabilities.includes('REFUND_ORDERS')) {
    return errorResponse('Forbidden: missing REFUND_ORDERS capability', 403);
  }

  if (order.status !== 'PAID') {
    return errorResponse(
      `Order is ${String(order.status).toLowerCase()} and cannot be refunded`,
      409,
    );
  }

  if (!order.stripe_payment_intent_id) {
    return errorResponse('Order has no payment intent', 409);
  }

  const { data: tenant, error: tenantError } = await admin
    .from('tenants')
    .select('id,name,stripe_account_id,stripe_charges_enabled')
    .eq('id', order.tenant_id)
    .maybeSingle();

  if (tenantError) {
    log.error('refund-order: tenant lookup failed', tenantError);
    return errorResponse('Failed to load club payment settings', 500);
  }

  if (!tenant?.stripe_account_id) {
    return errorResponse('This club has not connected Stripe yet', 409);
  }

  if (!tenant.stripe_charges_enabled) {
    return errorResponse('This club cannot issue refunds yet', 409);
  }

  const stripeAccountId = String(tenant.stripe_account_id);

  try {
    // Some payment methods (PromptPay, Konbini, bank transfers) cannot be
    // refunded automatically. Stripe emails the customer a link to collect
    // their bank details, so it needs the email used at checkout.
    let instructionsEmail: string | undefined;
    let paymentMethodType: string | undefined;

    try {
      const paymentIntent = await stripe.paymentIntents.retrieve(
        String(order.stripe_payment_intent_id),
        { expand: ['latest_charge'] },
        { stripeAccount: stripeAccountId },
      );
      const latestCharge = paymentIntent.latest_charge;
      const charge = latestCharge && typeof latestCharge !== 'string' ? latestCharge : null;
      paymentMethodType = charge?.payment_method_details?.type ?? undefined;
      instructionsEmail = charge?.billing_details?.email?.trim() || undefined;

      if (!instructionsEmail) {
        const { data: fan } = await admin
          .from('fans')
          .select('profile_id')
          .eq('tenant_id', order.tenant_id)
          .eq('id', order.fan_id)
          .maybeSingle();

        if (fan?.profile_id) {
          const { data: profile } = await admin
            .from('profiles')
            .select('email')
            .eq('id', fan.profile_id)
            .maybeSingle();
          instructionsEmail = profile?.email?.trim() || undefined;
        }
      }
    } catch (lookupError) {
      // Card refunds do not need the email; keep going and let Stripe decide.
      log.warn('refund-order: could not read payment method details', lookupError);
    }

    if (paymentMethodType && paymentMethodType !== 'card' && !instructionsEmail) {
      return errorResponse(
        'This payment method needs the customer email to process the refund, but none was found',
        409,
      );
    }

    const refund = await stripe.refunds.create(
      {
        payment_intent: String(order.stripe_payment_intent_id),
        reason: 'requested_by_customer',
        ...(instructionsEmail && paymentMethodType !== 'card'
          ? { instructions_email: instructionsEmail }
          : {}),
        metadata: {
          tenant_id: order.tenant_id,
          order_id: order.id,
          order_number: order.order_number,
          requested_by: user.id,
          ...(parsed.data.reason ? { note: parsed.data.reason } : {}),
        },
      },
      {
        stripeAccount: stripeAccountId,
        // v2 escapes the cached 4xx from the first attempt; a successful
        // refund is still replayed for retries with the same key.
        idempotencyKey: `refund:${order.id}:v2`,
      },
    );

    const status = toRefundStatus(refund.status);
    const amount = refund.amount / 100;
    const currency = refund.currency.toLowerCase();

    const { data: settled, error: settleError } = await admin.rpc('record_order_refund', {
      p_tenant_id: order.tenant_id,
      p_order_id: order.id,
      p_stripe_refund_id: refund.id,
      p_payment_intent_id: String(order.stripe_payment_intent_id),
      p_amount: amount,
      p_currency: currency,
      p_status: status,
      p_reason: parsed.data.reason ?? null,
    });

    if (settleError) {
      // Stripe already accepted the refund; the webhook settles the database.
      log.error('refund-order: refund issued but recording failed', settleError);
    } else {
      const { error: auditError } = await admin
        .from('order_refunds')
        .update({ requested_by: user.id })
        .eq('stripe_refund_id', refund.id);

      if (auditError) {
        log.warn('refund-order: could not record the requesting staff member', auditError);
      }
    }

    const recorded = Array.isArray(settled) ? settled[0] : settled;

    return jsonResponse({
      refundId: refund.id,
      refundStatus: status,
      amount,
      currency,
      orderStatus: recorded?.order_status ?? null,
      recorded: !settleError,
    });
  } catch (err) {
    log.error('refund-order: Stripe refund failed', err);
    return errorResponse('Payment provider error', 502);
  }
});

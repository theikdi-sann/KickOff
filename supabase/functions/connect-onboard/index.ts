import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { ConnectOnboardInputSchema } from '../_shared/dto/connect-onboard.ts';
import { log } from '../_shared/log.ts';
import { stripe } from '../_shared/stripe.ts';
import { createAdminClient, createUserClient, getAuthenticatedUser } from '../_shared/supabase.ts';

/**
 * Starts (or resumes) Stripe Connect onboarding for a club.
 *
 * Clubs are Standard connected accounts: they own their payments and dashboard.
 * The platform only stores the `acct_…` id and readiness flags; secret keys
 * never leave Edge Function secrets.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  if (!stripe) {
    log.error('connect-onboard: STRIPE_SECRET_KEY is not set');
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

  const parsed = ConnectOnboardInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse('Validation failed', 400, parsed.error.flatten().fieldErrors);
  }

  const userClient = createUserClient(req.headers.get('Authorization'));
  if (!userClient) {
    return errorResponse('Unauthorized', 401);
  }

  const { data: capabilities, error: capabilityError } = await userClient.rpc(
    'get_my_tenant_capabilities',
    { p_tenant_id: parsed.data.tenantId },
  );

  if (capabilityError) {
    log.error('connect-onboard: capability lookup failed', capabilityError);
    return errorResponse('Failed to check permissions', 500);
  }

  if (!Array.isArray(capabilities) || !capabilities.includes('MANAGE_PAYMENTS')) {
    return errorResponse('Forbidden: missing MANAGE_PAYMENTS capability', 403);
  }

  const admin = createAdminClient();
  const { data: tenant, error: tenantError } = await admin
    .from('tenants')
    .select(
      'id,name,slug,contact_email,country,stripe_account_id,stripe_charges_enabled,stripe_payouts_enabled,stripe_details_submitted',
    )
    .eq('id', parsed.data.tenantId)
    .maybeSingle();

  if (tenantError) {
    log.error('connect-onboard: tenant lookup failed', tenantError);
    return errorResponse('Failed to load club', 500);
  }

  if (!tenant) {
    return errorResponse('Club not found', 404);
  }

  try {
    let accountId = tenant.stripe_account_id;

    if (!accountId) {
      // Accounts v1 creation is closed to new integrations; v2 accounts work
      // with the v1 PaymentIntent/refund/account-link endpoints we use.
      const account = await stripe.v2.core.accounts.create({
        contact_email: tenant.contact_email ?? user.email ?? undefined,
        display_name: tenant.name,
        identity: { country: tenant.country },
        dashboard: 'full',
        configuration: {
          merchant: {
            capabilities: { card_payments: { requested: true } },
          },
        },
        defaults: {
          responsibilities: {
            fees_collector: 'stripe',
            losses_collector: 'stripe',
          },
        },
        metadata: { tenant_id: tenant.id, tenant_slug: tenant.slug },
        include: ['configuration.merchant', 'identity', 'defaults'],
      });
      accountId = account.id;

      const { error: saveError } = await admin
        .from('tenants')
        .update({
          stripe_account_id: accountId,
          stripe_account_type: 'standard',
        })
        .eq('id', tenant.id);

      if (saveError) {
        log.error('connect-onboard: failed to save account id', saveError);
        return errorResponse('Failed to record the Stripe account', 500);
      }
    }

    // v2 accounts still expose the familiar readiness flags through the v1
    // account endpoint (and account.updated events keep the same shape).
    const legacyAccount = await stripe.accounts.retrieve(accountId);
    const chargesEnabled = Boolean(legacyAccount.charges_enabled);
    const payoutsEnabled = Boolean(legacyAccount.payouts_enabled);
    const detailsSubmitted = Boolean(legacyAccount.details_submitted);

    const { error: syncError } = await admin
      .from('tenants')
      .update({
        stripe_account_type: 'standard',
        stripe_charges_enabled: chargesEnabled,
        stripe_payouts_enabled: payoutsEnabled,
        stripe_details_submitted: detailsSubmitted,
        ...(chargesEnabled && !tenant.stripe_charges_enabled
          ? { stripe_onboarded_at: new Date().toISOString() }
          : {}),
      })
      .eq('id', tenant.id);

    if (syncError) {
      log.error('connect-onboard: failed to sync account status', syncError);
      return errorResponse('Failed to update payment status', 500);
    }

    if (chargesEnabled) {
      return jsonResponse({
        accountId,
        chargesEnabled,
        payoutsEnabled,
        detailsSubmitted,
        onboardingUrl: null,
      });
    }

    const adminAppUrl = (Deno.env.get('ADMIN_APP_URL') ?? 'http://localhost:3000').replace(
      /\/$/,
      '',
    );
    const returnUrl = `${adminAppUrl}/club/${tenant.slug}/payments?stripe=return`;
    const refreshUrl = `${adminAppUrl}/club/${tenant.slug}/payments?stripe=refresh`;

    const link = await stripe.accountLinks.create({
      account: accountId,
      type: 'account_onboarding',
      return_url: returnUrl,
      refresh_url: refreshUrl,
    });

    return jsonResponse({
      accountId,
      chargesEnabled,
      payoutsEnabled,
      detailsSubmitted,
      onboardingUrl: link.url,
    });
  } catch (err) {
    log.error('connect-onboard: Stripe request failed', err);
    const message = err instanceof Error ? err.message : '';
    if (message.includes('signed up for Connect')) {
      return errorResponse(
        'Stripe Connect is not enabled on the platform account yet',
        409,
      );
    }
    return errorResponse('Payment provider error', 502);
  }
});

import Stripe from 'stripe';

/**
 * Shared Stripe client for the payment Edge Functions.
 *
 * The Deno runtime has no Node http stack, so the SDK is given its fetch-based
 * HTTP client. The module keeps `null` when the secret is unset so callers can
 * fail with a clear "not configured" response instead of throwing at import.
 */
const secret = Deno.env.get('STRIPE_SECRET_KEY');

export const stripe = secret
  ? new Stripe(secret, { httpClient: Stripe.createFetchHttpClient() })
  : null;

/** Webhook signing secret (`whsec_...`); used to verify Stripe callbacks. */
export const stripeWebhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? null;

/** SubtleCrypto provider required for async webhook signature verification. */
export const stripeCryptoProvider = Stripe.createSubtleCryptoProvider();

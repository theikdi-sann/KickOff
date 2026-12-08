-- ============================================================================
-- 0035: TENANT COUNTRY
-- ============================================================================
-- Stripe Accounts v2 require identity.country when a merchant configuration
-- is requested. Store the club's ISO-3166 alpha-2 country on the tenant.
-- ============================================================================

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'TH';

ALTER TABLE public.tenants
  DROP CONSTRAINT IF EXISTS tenants_country_check;

ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_country_check CHECK (country ~ '^[A-Z]{2}$');

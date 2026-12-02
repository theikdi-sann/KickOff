ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can view their own tenant"
ON public.tenants FOR SELECT TO authenticated
USING (public.is_tenant_staff(id));

-- Expose only safe columns to fans / public visitors via a view
-- (Runs with view-owner privileges by default, bypassing the staff-only RLS
--  on `public.tenants` strictly for these columns and active rows.)
CREATE OR REPLACE VIEW public.public_tenants AS
SELECT
 id,
  name,
  slug,
  support_email,
  website_url,
  currency,
  locale,
  timezone,
  logo_url,
  primary_color
FROM public.tenants
WHERE status = 'ACTIVE';

-- 3. Grant read access on the view
GRANT SELECT ON public.public_tenants TO anon, authenticated;

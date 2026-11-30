-- ============================================================================
-- RLS HELPER FUNCTIONS (SECURITY DEFINER)
-- ============================================================================

-- 1. Check if the current user is an ACTIVE staff member of a tenant
CREATE OR REPLACE FUNCTION public.is_tenant_staff(p_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff s
    WHERE s.tenant_id = p_tenant_id
      AND s.profile_id = auth.uid()
      AND s.employment_status = 'ACTIVE'
  );
$$;

-- 2. Check if the current user holds a specific active capability for a tenant
CREATE OR REPLACE FUNCTION public.has_capability(
  p_tenant_id uuid,
  p_capability_code public.capability_code
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff s
    JOIN public.staff_roles sr
      ON sr.tenant_id = s.tenant_id
     AND sr.staff_id = s.id
    JOIN public.roles r
      ON r.tenant_id = sr.tenant_id
     AND r.id = sr.role_id
    JOIN public.role_capabilities rc
      ON rc.role_id = r.id
    JOIN public.capabilities c
      ON c.id = rc.capability_id
    WHERE s.tenant_id = p_tenant_id
      AND s.profile_id = auth.uid()
      AND s.employment_status = 'ACTIVE'
      AND sr.assignment_status = 'ACTIVE'
      AND sr.start_date <= now()
      AND (sr.end_date IS NULL OR sr.end_date > now())
      AND r.is_active = true
      AND c.is_active = true
      AND c.capability_code = p_capability_code
  );
$$;

REVOKE ALL ON FUNCTION public.has_capability(uuid, public.capability_code) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_capability(uuid, public.capability_code) TO authenticated;
-- Restrict execution to authenticated users only
REVOKE ALL ON FUNCTION public.is_tenant_staff(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_tenant_staff(uuid) TO authenticated;
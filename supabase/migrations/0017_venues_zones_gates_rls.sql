-- ============================================================================
-- 0017: ZONE + GATE RLS POLICIES
-- ============================================================================
-- 0008/0010 enabled RLS on zones and gates but never added policies, so every
-- read returned an empty set and every write failed with 42501. The venue
-- pages need to read zones/gates (counts, detail view) and managers need to
-- create them.
-- ============================================================================

CREATE POLICY "Tenant staff can view zones"
ON public.zones FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id));

CREATE POLICY "Venue managers can manage zones"
ON public.zones FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_VENUES'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_VENUES'));

CREATE POLICY "Tenant staff can view gates"
ON public.gates FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id));

CREATE POLICY "Gate managers can manage gates"
ON public.gates FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_GATES'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_GATES'));

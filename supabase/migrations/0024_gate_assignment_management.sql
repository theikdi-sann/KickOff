-- ============================================================================
-- 0024: GATE ASSIGNMENT MANAGEMENT
-- ============================================================================
-- Check-in (rule D) requires a staff member to be assigned to a gate for a
-- match. Until now gate_assignments had no write path outside the service role,
-- so the check-in screen could never be operated. Match managers may now read
-- and manage assignments for their tenant.
-- ============================================================================

CREATE POLICY "Match managers can view gate assignments"
ON public.gate_assignments FOR SELECT TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_MATCHES'));

CREATE POLICY "Match managers can create gate assignments"
ON public.gate_assignments FOR INSERT TO authenticated
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_MATCHES'));

CREATE POLICY "Match managers can update gate assignments"
ON public.gate_assignments FOR UPDATE TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_MATCHES'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_MATCHES'));

CREATE POLICY "Match managers can delete gate assignments"
ON public.gate_assignments FOR DELETE TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_MATCHES'));

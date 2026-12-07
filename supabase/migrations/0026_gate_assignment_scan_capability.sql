-- ============================================================================
-- 0026: ONLY SCAN-CAPABLE STAFF CAN BE GATE-ASSIGNED
-- ============================================================================
-- The admin UI previously offered every active staff member for gate
-- assignment. Gate work requires SCAN_TICKETS or OVERRIDE_CHECKIN, so this
-- migration enforces that:
--   * a helper checks a *specific* staff member's active capabilities,
--   * a trigger blocks bad gate_assignments regardless of role (even service
--     role / future import paths),
--   * RLS INSERT/UPDATE policies require the assigned staff to be scan-capable,
--   * an RPC returns the assignable staff so the UI can filter its dropdown.
--
-- scan_ticket / scan_ticket_by_token already require SCAN_TICKETS (normal) or
-- OVERRIDE_CHECKIN (override) for the caller; those checks are unchanged and
-- remain the authoritative gate-scan authorization.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Does a specific staff member hold SCAN_TICKETS or OVERRIDE_CHECKIN?
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.staff_can_scan(
  p_tenant_id uuid,
  p_staff_id uuid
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
      AND s.id = p_staff_id
      AND s.employment_status = 'ACTIVE'
      AND sr.assignment_status = 'ACTIVE'
      AND sr.start_date <= now()
      AND (sr.end_date IS NULL OR sr.end_date > now())
      AND r.is_active = true
      AND c.is_active = true
      AND c.capability_code IN ('SCAN_TICKETS', 'OVERRIDE_CHECKIN')
  );
$$;

REVOKE ALL ON FUNCTION public.staff_can_scan(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_can_scan(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Staff the caller may put on a gate (requires MANAGE_MATCHES)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_gate_assignable_staff(p_tenant_id uuid)
RETURNS TABLE (staff_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT s.id
  FROM public.staff s
  WHERE s.tenant_id = p_tenant_id
    AND s.employment_status = 'ACTIVE'
    AND public.has_capability(p_tenant_id, 'MANAGE_MATCHES')
    AND public.staff_can_scan(p_tenant_id, s.id)
  ORDER BY s.id;
$$;

REVOKE ALL ON FUNCTION public.list_gate_assignable_staff(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_gate_assignable_staff(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Trigger: hard guarantee at the table level
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_gate_assignment_scan_capability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.staff_can_scan(NEW.tenant_id, NEW.staff_id) THEN
    RAISE EXCEPTION 'Staff member does not hold SCAN_TICKETS or OVERRIDE_CHECKIN'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gate_assignment_scan_capability ON public.gate_assignments;
CREATE TRIGGER trg_gate_assignment_scan_capability
  BEFORE INSERT OR UPDATE ON public.gate_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_gate_assignment_scan_capability();

-- ---------------------------------------------------------------------------
-- RLS: INSERT/UPDATE also require a scan-capable target staff member
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Match managers can create gate assignments" ON public.gate_assignments;
DROP POLICY IF EXISTS "Match managers can update gate assignments" ON public.gate_assignments;

CREATE POLICY "Match managers can create gate assignments"
ON public.gate_assignments FOR INSERT TO authenticated
WITH CHECK (
  public.has_capability(tenant_id, 'MANAGE_MATCHES')
  AND public.staff_can_scan(tenant_id, staff_id)
);

CREATE POLICY "Match managers can update gate assignments"
ON public.gate_assignments FOR UPDATE TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_MATCHES'))
WITH CHECK (
  public.has_capability(tenant_id, 'MANAGE_MATCHES')
  AND public.staff_can_scan(tenant_id, staff_id)
);

-- ============================================================================
-- 0023: ORDERS READ MODEL + GATE CHECK-IN (RULE D)
-- ============================================================================
-- 1) tickets/seats/profiles profiles needed by the Orders screens.
-- 2) gate_assignments is enforced for check-in (staff must be assigned to the
--    gate for that match) and the gate must belong to the ticket's seat zone.
-- 3) scan_ticket now records checked_in_by / checked_in_gate_id.
-- 4) scan_ticket_by_token resolves a QR token server-side, so the scanner does
--    not need broad ticket reads.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Read access for Orders
-- ---------------------------------------------------------------------------
CREATE POLICY "Staff can view tickets"
ON public.tickets FOR SELECT TO authenticated
USING (
  public.has_capability(tenant_id, 'VIEW_ORDERS')
  OR public.has_capability(tenant_id, 'SCAN_TICKETS')
  OR public.has_capability(tenant_id, 'OVERRIDE_CHECKIN')
  OR public.has_capability(tenant_id, 'VIEW_AUDIT_LOGS')
);

CREATE POLICY "Fans can view their own tickets"
ON public.tickets FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.fans f
    WHERE f.tenant_id = tickets.tenant_id
      AND f.id = tickets.fan_id
      AND f.profile_id = auth.uid()
  )
);

CREATE POLICY "Tenant staff can view seats"
ON public.seats FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id));

CREATE POLICY "Fans can view seats on their tickets"
ON public.seats FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.tickets t
    JOIN public.fans f
      ON f.tenant_id = t.tenant_id
     AND f.id = t.fan_id
    WHERE t.tenant_id = seats.tenant_id
      AND t.seat_id = seats.id
      AND f.profile_id = auth.uid()
  )
);

CREATE POLICY "Order staff can view fan profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.fans f
    WHERE f.profile_id = profiles.id
      AND public.has_capability(f.tenant_id, 'VIEW_ORDERS')
  )
);

-- ---------------------------------------------------------------------------
-- Gate assignments (read own assignments for the check-in screen)
-- ---------------------------------------------------------------------------
CREATE POLICY "Staff can view their own gate assignments"
ON public.gate_assignments FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.staff s
    WHERE s.tenant_id = gate_assignments.tenant_id
      AND s.id = gate_assignments.staff_id
      AND s.profile_id = auth.uid()
      AND s.employment_status = 'ACTIVE'
  )
);

-- ---------------------------------------------------------------------------
-- scan_ticket: enforce assignment + zone, record who/where
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.scan_ticket(
  p_tenant_id uuid,
  p_match_id uuid,
  p_ticket_id uuid,
  p_gate_id uuid DEFAULT NULL,
  p_is_override boolean DEFAULT false,
  p_override_reason text DEFAULT NULL
)
RETURNS TABLE (
  scan_result public.ticket_scan_result,
  log_id uuid,
  scanned_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_staff_id uuid;
  v_ticket record;
  v_result public.ticket_scan_result;
  v_log_id uuid;
  v_now timestamptz := now();
  v_gate_zone_id uuid;
BEGIN
  -- 1. Caller must be active staff in this tenant.
  SELECT s.id INTO v_staff_id
  FROM public.staff s
  WHERE s.tenant_id = p_tenant_id
    AND s.profile_id = auth.uid()
    AND s.employment_status = 'ACTIVE';

  IF v_staff_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: caller is not active staff for this tenant'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Capability checks.
  IF p_is_override THEN
    IF NOT public.has_capability(p_tenant_id, 'OVERRIDE_CHECKIN') THEN
      RAISE EXCEPTION 'Forbidden: missing OVERRIDE_CHECKIN capability'
        USING ERRCODE = '42501';
    END IF;
    IF p_override_reason IS NULL OR btrim(p_override_reason) = '' THEN
      RAISE EXCEPTION 'Override reason is required when p_is_override is true'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    IF NOT public.has_capability(p_tenant_id, 'SCAN_TICKETS') THEN
      RAISE EXCEPTION 'Forbidden: missing SCAN_TICKETS capability'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- 3. Gate must exist, be assigned to this staff member for this match,
  --    and (checked later) belong to the ticket's zone.
  IF p_gate_id IS NOT NULL THEN
    SELECT g.zone_id INTO v_gate_zone_id
    FROM public.gates g
    WHERE g.tenant_id = p_tenant_id
      AND g.id = p_gate_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Gate not found for this tenant'
        USING ERRCODE = 'P0002';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.gate_assignments ga
      WHERE ga.tenant_id = p_tenant_id
        AND ga.match_id = p_match_id
        AND ga.staff_id = v_staff_id
        AND ga.gate_id = p_gate_id
    ) THEN
      RAISE EXCEPTION 'Forbidden: staff is not assigned to this gate for this match'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- 4. Lock the ticket row to prevent concurrent double-scan races.
  SELECT t.id, t.match_id, t.status, se.zone_id AS seat_zone_id
  INTO v_ticket
  FROM public.tickets t
  JOIN public.seats se
    ON se.tenant_id = t.tenant_id
   AND se.id = t.seat_id
  WHERE t.id = p_ticket_id
    AND t.tenant_id = p_tenant_id
  FOR UPDATE OF t;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found for this tenant'
      USING ERRCODE = 'P0002';
  END IF;

  -- 5. Evaluate scan rules.
  IF v_ticket.match_id <> p_match_id THEN
    v_result := 'WRONG_MATCH';

  ELSIF p_gate_id IS NOT NULL
        AND v_ticket.seat_zone_id IS DISTINCT FROM v_gate_zone_id THEN
    v_result := 'WRONG_GATE';

  ELSIF v_ticket.status = 'CHECKED_IN' THEN
    IF p_is_override THEN
      UPDATE public.tickets
      SET checked_in_at = v_now,
          checked_in_by = v_staff_id,
          checked_in_gate_id = p_gate_id,
          updated_at = v_now
      WHERE id = p_ticket_id;
      v_result := 'OVERRIDE_ENTRY';
    ELSE
      v_result := 'DUPLICATE';
    END IF;

  ELSIF v_ticket.status <> 'VALID' THEN
    v_result := 'INVALID_STATUS';

  ELSE
    UPDATE public.tickets
    SET status = 'CHECKED_IN',
        checked_in_at = v_now,
        checked_in_by = v_staff_id,
        checked_in_gate_id = p_gate_id,
        updated_at = v_now
    WHERE id = p_ticket_id;

    v_result := CASE WHEN p_is_override THEN 'OVERRIDE_ENTRY' ELSE 'VALID_ENTRY' END;
  END IF;

  -- 6. Always append the scan attempt (valid, override, or rejected).
  INSERT INTO public.ticket_scan_logs (
    tenant_id,
    match_id,
    ticket_id,
    gate_id,
    scanned_by_staff_id,
    scan_result,
    override_reason,
    scanned_at
  )
  VALUES (
    p_tenant_id,
    p_match_id,
    p_ticket_id,
    p_gate_id,
    v_staff_id,
    v_result,
    CASE WHEN p_is_override THEN btrim(p_override_reason) ELSE NULL END,
    v_now
  )
  RETURNING id INTO v_log_id;

  RETURN QUERY SELECT v_result, v_log_id, v_now;
END;
$$;

REVOKE ALL ON FUNCTION public.scan_ticket(uuid, uuid, uuid, uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.scan_ticket(uuid, uuid, uuid, uuid, boolean, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- scan_ticket_by_token: resolve QR token then run scan_ticket
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.scan_ticket_by_token(
  p_tenant_id uuid,
  p_match_id uuid,
  p_qr_token text,
  p_gate_id uuid DEFAULT NULL,
  p_is_override boolean DEFAULT false,
  p_override_reason text DEFAULT NULL
)
RETURNS TABLE (
  scan_result public.ticket_scan_result,
  log_id uuid,
  scanned_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ticket_id uuid;
BEGIN
  IF p_qr_token IS NULL OR btrim(p_qr_token) = '' THEN
    RAISE EXCEPTION 'QR token is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT t.id INTO v_ticket_id
  FROM public.tickets t
  WHERE t.tenant_id = p_tenant_id
    AND t.qr_token = btrim(p_qr_token);

  IF v_ticket_id IS NULL THEN
    RAISE EXCEPTION 'Ticket not found for this QR token'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.scan_ticket(
    p_tenant_id,
    p_match_id,
    v_ticket_id,
    p_gate_id,
    p_is_override,
    p_override_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.scan_ticket_by_token(uuid, uuid, text, uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.scan_ticket_by_token(uuid, uuid, text, uuid, boolean, text) TO authenticated;

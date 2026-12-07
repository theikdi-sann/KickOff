-- ============================================================================
-- 0025: REQUIRE A GATE ON EVERY TICKET SCAN
-- ============================================================================
-- Every scan must identify the gate it happened at, so ticket_scan_logs.gate_id
-- becomes NOT NULL. The FK previously used ON DELETE SET NULL, which cannot
-- coexist with NOT NULL; deleting a gate that has scan history is now blocked
-- (ON DELETE RESTRICT) to preserve the audit trail.
--
-- scan_ticket / scan_ticket_by_token now require p_gate_id. Null gates are
-- rejected before any log is written, and the gate-assignment + seat-zone
-- checks are always enforced (no more "skip when gate is null" path).
-- ============================================================================

ALTER TABLE public.ticket_scan_logs
  ALTER COLUMN gate_id SET NOT NULL;

ALTER TABLE public.ticket_scan_logs
  DROP CONSTRAINT ticket_scan_logs_tenant_id_gate_id_fkey,
  ADD CONSTRAINT ticket_scan_logs_tenant_id_gate_id_fkey
    FOREIGN KEY (tenant_id, gate_id)
    REFERENCES public.gates(tenant_id, id) ON DELETE RESTRICT;

-- PostgreSQL cannot remove a parameter default via CREATE OR REPLACE, so the
-- functions must be dropped before their signatures change from optional gate
-- to required gate. The whole migration runs in one transaction.
DROP FUNCTION IF EXISTS public.scan_ticket_by_token(uuid, uuid, text, uuid, boolean, text);
DROP FUNCTION IF EXISTS public.scan_ticket(uuid, uuid, uuid, uuid, boolean, text);

-- ---------------------------------------------------------------------------
-- scan_ticket: enforce gate (required) + assignment + zone, record who/where
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.scan_ticket(
  p_tenant_id uuid,
  p_match_id uuid,
  p_ticket_id uuid,
  p_gate_id uuid,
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
  -- 1. A gate is mandatory for every scan.
  IF p_gate_id IS NULL THEN
    RAISE EXCEPTION 'Gate is required for check-in'
      USING ERRCODE = '22023';
  END IF;

  -- 2. Caller must be active staff in this tenant.
  SELECT s.id INTO v_staff_id
  FROM public.staff s
  WHERE s.tenant_id = p_tenant_id
    AND s.profile_id = auth.uid()
    AND s.employment_status = 'ACTIVE';

  IF v_staff_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: caller is not active staff for this tenant'
      USING ERRCODE = '42501';
  END IF;

  -- 3. Capability checks.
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

  -- 4. Gate must exist, be assigned to this staff member for this match,
  --    and (checked later) belong to the ticket's zone.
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

  -- 5. Lock the ticket row to prevent concurrent double-scan races.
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

  -- 6. Evaluate scan rules.
  IF v_ticket.match_id <> p_match_id THEN
    v_result := 'WRONG_MATCH';

  ELSIF v_ticket.seat_zone_id IS DISTINCT FROM v_gate_zone_id THEN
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

  -- 7. Always append the scan attempt (valid, override, or rejected).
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
  p_gate_id uuid,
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
  IF p_gate_id IS NULL THEN
    RAISE EXCEPTION 'Gate is required for check-in'
      USING ERRCODE = '22023';
  END IF;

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

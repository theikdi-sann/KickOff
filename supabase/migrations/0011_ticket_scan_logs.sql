-- ============================================================================
-- 0007_ticket_scan_logs.sql
-- Append-only gate scan telemetry + atomic SECURITY DEFINER scan_ticket() RPC
-- ============================================================================

-- 1. Scan result enum (auto-generated into database.types.ts via pnpm db:types)
CREATE TYPE public.ticket_scan_result AS ENUM (
  'VALID_ENTRY',
  'OVERRIDE_ENTRY',
  'DUPLICATE',
  'WRONG_GATE',
  'WRONG_MATCH',
  'INVALID_STATUS'
);

CREATE TABLE public.ticket_scan_logs (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL,
  ticket_id uuid NOT NULL,
  gate_id uuid,
  scanned_by_staff_id uuid NOT NULL,
  scan_result public.ticket_scan_result NOT NULL,
  override_reason text,
  scanned_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, match_id)
    REFERENCES public.matches(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, ticket_id)
    REFERENCES public.tickets(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, gate_id)
    REFERENCES public.gates(tenant_id, id) ON DELETE SET NULL (gate_id),
  FOREIGN KEY (tenant_id, scanned_by_staff_id)
    REFERENCES public.staff(tenant_id, id) ON DELETE RESTRICT
);


CREATE INDEX idx_ticket_scan_logs_ticket
  ON public.ticket_scan_logs (tenant_id, ticket_id, scanned_at DESC);

CREATE INDEX idx_ticket_scan_logs_match_gate
  ON public.ticket_scan_logs (tenant_id, match_id, gate_id, scanned_at DESC);

-- 3. RLS: Read-only for authorized staff; writes happen exclusively via scan_ticket()
ALTER TABLE public.ticket_scan_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Gate and audit staff can view scan logs"
ON public.ticket_scan_logs FOR SELECT TO authenticated
USING (
  public.has_capability(tenant_id, 'SCAN_TICKETS')
  OR public.has_capability(tenant_id, 'OVERRIDE_CHECKIN')
  OR public.has_capability(tenant_id, 'VIEW_AUDIT_LOGS')
);


-- 4. Atomic Check-In RPC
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
BEGIN
  -- 1. Verify caller is active staff in this tenant
  SELECT s.id INTO v_staff_id
  FROM public.staff s
  WHERE s.tenant_id = p_tenant_id
    AND s.profile_id = auth.uid()
    AND s.employment_status = 'ACTIVE';

  IF v_staff_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: caller is not active staff for this tenant'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Enforce capability checks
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

  -- 3. Lock the ticket row to prevent concurrent double-scan race conditions
  SELECT t.id, t.match_id, t.status
  INTO v_ticket
  FROM public.tickets t
  WHERE t.id = p_ticket_id
    AND t.tenant_id = p_tenant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket not found for this tenant'
      USING ERRCODE = 'P0002';
  END IF;

  -- 4. Evaluate scan rules
  IF v_ticket.match_id <> p_match_id THEN
    v_result := 'WRONG_MATCH';

  ELSIF v_ticket.status = 'CHECKED_IN' THEN
    IF p_is_override THEN
      UPDATE public.tickets
      SET checked_in_at = v_now,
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
        updated_at = v_now
    WHERE id = p_ticket_id;

    v_result := CASE WHEN p_is_override THEN 'OVERRIDE_ENTRY' ELSE 'VALID_ENTRY' END;
  END IF;

  -- 5. Always append the scan attempt (valid, override, or rejected)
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
-- ============================================================================
-- 0019: GATE OPENING POLICY + MATCH ZONE PRICE RLS
-- ============================================================================
-- 1) Tenants get a configurable gate-opening lead time. Matches store an
--    absolute `gates_open_at`; when it is not supplied the DB derives it from
--    `kick_off_at - tenants.gate_open_offset_minutes`.
-- 2) `match_zone_prices` had RLS enabled with zero policies (same bug class as
--    zones/gates before 0017), so pricing was unreadable and unwritable.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Gate opening policy
-- ---------------------------------------------------------------------------
ALTER TABLE public.tenants
  ADD COLUMN gate_open_offset_minutes int NOT NULL DEFAULT 120;

ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_gate_open_offset_minutes_check
  CHECK (gate_open_offset_minutes BETWEEN 0 AND 1440);

-- Only holders of MANAGE_MATCHES may change the policy. A SECURITY DEFINER
-- function avoids adding a broad UPDATE policy on `tenants` (which would let
-- clients rewrite name/currency/status).
CREATE OR REPLACE FUNCTION public.set_gate_open_offset(
  p_tenant_id uuid,
  p_minutes int
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.has_capability(p_tenant_id, 'MANAGE_MATCHES') THEN
    RAISE EXCEPTION 'Not allowed to change the gate opening policy'
      USING ERRCODE = '42501';
  END IF;

  IF p_minutes IS NULL OR p_minutes < 0 OR p_minutes > 1440 THEN
    RAISE EXCEPTION 'Gate open offset must be between 0 and 1440 minutes'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenants
     SET gate_open_offset_minutes = p_minutes,
         updated_at = now()
   WHERE id = p_tenant_id;

  RETURN p_minutes;
END;
$$;

REVOKE ALL ON FUNCTION public.set_gate_open_offset(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_gate_open_offset(uuid, int) TO authenticated;

-- Derive `gates_open_at` from the tenant policy when it is omitted.
CREATE OR REPLACE FUNCTION public.fill_match_gates_open_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_offset int;
BEGIN
  IF NEW.gates_open_at IS NULL THEN
    SELECT t.gate_open_offset_minutes
      INTO v_offset
      FROM public.tenants t
     WHERE t.id = NEW.tenant_id;

    IF v_offset IS NOT NULL THEN
      NEW.gates_open_at := NEW.kick_off_at - pg_catalog.make_interval(mins => v_offset);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_matches_fill_gates_open_at ON public.matches;
CREATE TRIGGER trg_matches_fill_gates_open_at
BEFORE INSERT OR UPDATE OF kick_off_at, gates_open_at ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.fill_match_gates_open_at();

-- ---------------------------------------------------------------------------
-- match_zone_prices RLS
-- ---------------------------------------------------------------------------
CREATE POLICY "Tenant staff can view match zone prices"
ON public.match_zone_prices FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id));

CREATE POLICY "Match managers can manage match zone prices"
ON public.match_zone_prices FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_MATCHES'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_MATCHES'));

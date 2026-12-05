-- ============================================================================
-- 0018: ZONE AND GATE COLUMNS USED BY THE ADMIN UI
-- ============================================================================
-- The venue screens model zones with a code/type/capacity and gates with a
-- code. Gates stay attached to a zone (gate -> zone -> venue), which is how
-- ticket check-in routes a gate to its zone.
-- ============================================================================

CREATE TYPE public.zone_type AS ENUM ('SEATED', 'GENERAL_ADMISSION');

ALTER TABLE public.zones
  ADD COLUMN code text,
  ADD COLUMN zone_type public.zone_type NOT NULL DEFAULT 'SEATED',
  ADD COLUMN capacity int;

ALTER TABLE public.zones
  ADD CONSTRAINT zones_tenant_venue_code_key UNIQUE (tenant_id, venue_id, code);

ALTER TABLE public.gates
  ADD COLUMN code text;

CREATE UNIQUE INDEX uq_gates_tenant_zone_code
  ON public.gates (tenant_id, zone_id, code)
  WHERE code IS NOT NULL;

-- ============================================================================
-- 0041: ZONE CAPACITY ENFORCEMENT
-- ============================================================================
-- `zones.capacity` is a hard limit:
--   NULL  -> unlimited
--   0     -> no active seats allowed
--   n > 0 -> at most n active seats
-- Only active seats count. Both triggers take a row lock on the zone first,
-- so two concurrent writers cannot both slip past the limit.
-- ============================================================================

ALTER TABLE public.zones
  DROP CONSTRAINT IF EXISTS zones_capacity_non_negative;

ALTER TABLE public.zones
  ADD CONSTRAINT zones_capacity_non_negative
  CHECK (capacity IS NULL OR capacity >= 0);

-- ---------------------------------------------------------------------------
-- Seat insert / activation / zone move
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assert_zone_capacity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_capacity int;
  v_name text;
  v_active int;
BEGIN
  -- Serialise every writer for this zone on the zone row itself.
  SELECT z.capacity, z.name
  INTO v_capacity, v_name
  FROM public.zones z
  WHERE z.tenant_id = NEW.tenant_id
    AND z.id = NEW.zone_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Zone % does not exist', NEW.zone_id
      USING ERRCODE = '23503';
  END IF;

  IF v_capacity IS NULL THEN
    RETURN NEW;
  END IF;

  -- Count the zone without the row being written, then add it if it will be
  -- active. In a BEFORE trigger the new row is not in the table yet.
  SELECT count(*)
  INTO v_active
  FROM public.seats s
  WHERE s.tenant_id = NEW.tenant_id
    AND s.zone_id = NEW.zone_id
    AND s.is_active
    AND s.id <> NEW.id;

  IF NEW.is_active THEN
    v_active := v_active + 1;
  END IF;

  IF v_active > v_capacity THEN
    RAISE EXCEPTION
      'Zone "%" would have more than capacity: % active seats, capacity %',
      v_name, v_active, v_capacity
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS seats_zone_capacity ON public.seats;
CREATE TRIGGER seats_zone_capacity
  BEFORE INSERT OR UPDATE OF is_active, zone_id, tenant_id ON public.seats
  FOR EACH ROW EXECUTE FUNCTION public.assert_zone_capacity();

-- ---------------------------------------------------------------------------
-- Lowering a zone's capacity below its active seats
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assert_zone_capacity_on_zone()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_active int;
BEGIN
  IF NEW.capacity IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT count(*)
  INTO v_active
  FROM public.seats s
  WHERE s.tenant_id = NEW.tenant_id
    AND s.zone_id = NEW.id
    AND s.is_active;

  IF v_active > NEW.capacity THEN
    RAISE EXCEPTION
      'Capacity cannot be below existing seats: % active seats, capacity %',
      v_active, NEW.capacity
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zones_capacity_check ON public.zones;
CREATE TRIGGER zones_capacity_check
  BEFORE UPDATE OF capacity ON public.zones
  FOR EACH ROW EXECUTE FUNCTION public.assert_zone_capacity_on_zone();

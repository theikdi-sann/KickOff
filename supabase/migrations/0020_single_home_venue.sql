-- ============================================================================
-- 0020: ONE HOME VENUE PER CLUB
-- ============================================================================
-- A club's own stadium is the single `is_home = true` venue per tenant, and a
-- home venue is always the default venue. Away venues stay `is_home = false`
-- and `is_default = false`.
--
-- A BEFORE trigger demotes the previous home/default venue when another venue
-- is marked as home, so the admin UI can simply set the flag. The partial
-- unique indexes remain as a hard guarantee if the trigger is ever bypassed.
-- ============================================================================

-- Normalise any pre-existing mismatch before adding the constraints.
UPDATE public.venues
   SET is_default = is_home
 WHERE is_default IS DISTINCT FROM is_home;

ALTER TABLE public.venues
  ADD CONSTRAINT venues_home_matches_default
  CHECK (is_home = is_default);

CREATE UNIQUE INDEX IF NOT EXISTS uq_venues_one_home
  ON public.venues (tenant_id)
  WHERE is_home = true;

CREATE OR REPLACE FUNCTION public.enforce_single_home_venue()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.is_home THEN
    NEW.is_default := true;

    UPDATE public.venues
       SET is_home = false,
           is_default = false,
           updated_at = now()
     WHERE tenant_id = NEW.tenant_id
       AND id <> NEW.id
       AND (is_home OR is_default);
  ELSE
    NEW.is_default := false;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_venues_single_home ON public.venues;
CREATE TRIGGER trg_venues_single_home
BEFORE INSERT OR UPDATE OF is_home, is_default ON public.venues
FOR EACH ROW EXECUTE FUNCTION public.enforce_single_home_venue();

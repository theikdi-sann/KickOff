-- ============================================================================
-- 0021: MULTIPLE HOME VENUES, ONE DEFAULT
-- ============================================================================
-- Correction to 0020: a club may register several home venues (`is_home`),
-- but only one of them is the default stadium (`is_default`).
--
-- Rules:
--   * `is_home` may be true for many venues.
--   * `is_default` is unique per tenant (existing `uq_venues_one_default`).
--   * A default venue must also be a home venue.
-- ============================================================================

ALTER TABLE public.venues
  DROP CONSTRAINT IF EXISTS venues_home_matches_default;

DROP INDEX IF EXISTS public.uq_venues_one_home;

CREATE OR REPLACE FUNCTION public.enforce_single_home_venue()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.is_default THEN
    -- The default stadium is always one of the home venues.
    NEW.is_home := true;

    -- Only one default per tenant.
    UPDATE public.venues
       SET is_default = false,
           updated_at = now()
     WHERE tenant_id = NEW.tenant_id
       AND id <> NEW.id
       AND is_default;
  ELSIF NOT NEW.is_home THEN
    -- A non-home venue cannot be the default.
    NEW.is_default := false;
  END IF;

  RETURN NEW;
END;
$$;

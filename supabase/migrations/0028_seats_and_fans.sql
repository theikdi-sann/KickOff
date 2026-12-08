-- ============================================================================
-- 0028: SEAT INVENTORY WRITE ACCESS + SUPPORTER (FAN) BOOTSTRAP
-- ============================================================================
-- Seats had RLS enabled with SELECT policies only, so no one could create
-- inventory. Seat rows belong to a zone, so the same capability that manages
-- zones (MANAGE_VENUES) manages seats.
--
-- Fans are per-tenant supporter records. A signed-in account can become a fan
-- of any active club; the row is created on demand for the caller only (the
-- SECURITY DEFINER functions never accept a profile id). The mobile app has no
-- tenant claim yet, so `ensure_my_fan_by_slug` resolves the active club by the
-- build's slug and then calls the core function.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Seat write access (SELECT is already granted to tenant staff in 0023)
-- ---------------------------------------------------------------------------
CREATE POLICY "Venue managers can manage seats"
ON public.seats FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_VENUES'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_VENUES'));

-- ---------------------------------------------------------------------------
-- Per-zone seat counts for the venue screen (avoids fetching every row)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seat_counts_by_zone(
  p_tenant_id uuid,
  p_venue_id uuid
)
RETURNS TABLE (zone_id uuid, seat_count bigint, active_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    z.id,
    COUNT(s.id),
    COUNT(s.id) FILTER (WHERE s.is_active)
  FROM public.zones z
  LEFT JOIN public.seats s
    ON s.tenant_id = z.tenant_id
   AND s.zone_id = z.id
  WHERE z.tenant_id = p_tenant_id
    AND z.venue_id = p_venue_id
    AND public.is_tenant_staff(p_tenant_id)
  GROUP BY z.id;
$$;

REVOKE ALL ON FUNCTION public.seat_counts_by_zone(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.seat_counts_by_zone(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Get-or-create the caller's fan row for a tenant
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_my_fan(p_tenant_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile_id uuid := auth.uid();
  v_fan_id uuid;
BEGIN
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: sign-in required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.tenants t
    WHERE t.id = p_tenant_id
      AND t.status = 'ACTIVE'
  ) THEN
    RAISE EXCEPTION 'Club not found or inactive'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.fans (tenant_id, profile_id)
  VALUES (p_tenant_id, v_profile_id)
  ON CONFLICT (tenant_id, profile_id) DO NOTHING
  RETURNING id INTO v_fan_id;

  IF v_fan_id IS NULL THEN
    SELECT f.id INTO v_fan_id
    FROM public.fans f
    WHERE f.tenant_id = p_tenant_id
      AND f.profile_id = v_profile_id;
  END IF;

  RETURN v_fan_id;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_my_fan(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_my_fan(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Same, resolving the club by slug (used by the white-label mobile build)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ensure_my_fan_by_slug(p_slug text)
RETURNS TABLE (tenant_id uuid, fan_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant_id uuid;
BEGIN
  IF p_slug IS NULL OR btrim(p_slug) = '' THEN
    RAISE EXCEPTION 'Club slug is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT t.id INTO v_tenant_id
  FROM public.tenants t
  WHERE t.slug = btrim(p_slug)
    AND t.status = 'ACTIVE';

  IF v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Club not found'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY
  SELECT v_tenant_id, public.ensure_my_fan(v_tenant_id);
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_my_fan_by_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_my_fan_by_slug(text) TO authenticated;

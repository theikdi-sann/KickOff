-- ============================================================================
-- 0044: ADMIN MATCH SEAT MAP (READ-ONLY SEAT SALES DASHBOARD)
-- ============================================================================
-- The club match detail page needs to show every active seat of the match
-- venue together with its live sales state, plus a running revenue/profit
-- figure. fan_match_sales() cannot be reused because it only serves
-- SCHEDULED home matches, hides unpriced zones and exposes fan-centric data.
--
-- This RPC is read-only, capability-gated to MANAGE_MATCHES and returns:
--   * every active seat in every zone of the match venue (priced or not)
--   * seat status derived exactly like fan_match_sales (0030)
--   * per-zone and overall totals
--   * revenue, platform fee and profit for the match
--
-- No fan personal data is returned. Only seat coordinates and the sales
-- state, which is what the staff dashboard needs.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.admin_match_seat_map(
  p_tenant_id uuid,
  p_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_match public.matches%ROWTYPE;
  v_currency text;
  v_fee_bps int;
  v_result jsonb;
BEGIN
  IF NOT public.has_capability(p_tenant_id, 'MANAGE_MATCHES') THEN
    RAISE EXCEPTION 'Not authorized to view seat sales'
      USING ERRCODE = '42501';
  END IF;

  SELECT m.* INTO v_match
  FROM public.matches m
  WHERE m.tenant_id = p_tenant_id
    AND m.id = p_match_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT t.currency, t.application_fee_bps
  INTO v_currency, v_fee_bps
  FROM public.tenants t
  WHERE t.id = p_tenant_id;

  IF v_currency IS NULL THEN
    RAISE EXCEPTION 'Club not found'
      USING ERRCODE = 'P0002';
  END IF;

  WITH live AS (
    -- Same derivation as fan_match_sales: a HELD ticket only holds a seat
    -- while its order is PENDING and unexpired. Everything else with a
    -- VALID/CHECKED_IN ticket is sold.
    SELECT
      t.seat_id,
      t.status,
      o.expires_at
    FROM public.tickets t
    JOIN public.orders o
      ON o.tenant_id = t.tenant_id
     AND o.id = t.order_id
    WHERE t.tenant_id = p_tenant_id
      AND t.match_id = p_match_id
      AND t.status IN ('HELD', 'VALID', 'CHECKED_IN')
      AND (
        t.status <> 'HELD'
        OR (o.status = 'PENDING' AND o.expires_at > v_now)
      )
  ),
  seat_rows AS (
    SELECT
      s.id,
      s.zone_id,
      z.name AS zone_name,
      z.code AS zone_code,
      z.zone_type::text AS zone_type,
      z.capacity AS zone_capacity,
      s.row_label,
      s.seat_number,
      s.seat_label,
      s.seat_type::text AS seat_type,
      pz.price,
      (pz.price IS NOT NULL AND pz.is_active) AS is_priced,
      CASE
        WHEN lv.seat_id IS NULL THEN 'AVAILABLE'
        WHEN lv.status = 'HELD' THEN 'HELD'
        ELSE 'SOLD'
      END AS seat_status,
      coalesce(lv.status = 'CHECKED_IN', false) AS checked_in
    FROM public.zones z
    JOIN public.seats s
      ON s.tenant_id = z.tenant_id
     AND s.zone_id = z.id
     AND s.is_active
    LEFT JOIN public.match_zone_prices pz
      ON pz.tenant_id = p_tenant_id
     AND pz.match_id = p_match_id
     AND pz.zone_id = z.id
    LEFT JOIN live lv
      ON lv.seat_id = s.id
    WHERE z.tenant_id = p_tenant_id
      AND z.venue_id = v_match.venue_id
  ),
  zone_rows AS (
    SELECT
      sr.zone_id,
      sr.zone_name,
      sr.zone_code,
      sr.zone_type,
      sr.zone_capacity,
      sr.price,
      bool_or(sr.is_priced) AS is_priced,
      count(*) AS seats_total,
      count(*) FILTER (WHERE sr.seat_status = 'AVAILABLE') AS seats_available,
      count(*) FILTER (WHERE sr.seat_status = 'HELD') AS seats_held,
      count(*) FILTER (WHERE sr.seat_status = 'SOLD') AS seats_sold
    FROM seat_rows sr
    GROUP BY
      sr.zone_id, sr.zone_name, sr.zone_code, sr.zone_type,
      sr.zone_capacity, sr.price
  ),
  revenue_rows AS (
    SELECT
      coalesce(sum(t.price), 0) AS revenue,
      count(*) FILTER (WHERE t.checked_in_at IS NOT NULL) AS checked_in
    FROM public.tickets t
    WHERE t.tenant_id = p_tenant_id
      AND t.match_id = p_match_id
      AND t.status IN ('VALID', 'CHECKED_IN')
  ),
  totals AS (
    SELECT
      count(*) AS seats_total,
      count(*) FILTER (WHERE sr.seat_status = 'AVAILABLE') AS available,
      count(*) FILTER (WHERE sr.seat_status = 'HELD') AS held,
      count(*) FILTER (WHERE sr.seat_status = 'SOLD') AS sold
    FROM seat_rows sr
  ),
  money AS (
    SELECT
      rr.revenue,
      rr.checked_in,
      round(rr.revenue * greatest(v_fee_bps, 0) / 10000.0, 2) AS platform_fee
    FROM revenue_rows rr
  )
  SELECT jsonb_build_object(
    'generatedAt', v_now,
    'currency', v_currency,
    'feeBps', v_fee_bps,
    'matchId', v_match.id,
    'matchStatus', v_match.status,
    'venueId', v_match.venue_id,
    'revenue', m.revenue,
    'platformFee', m.platform_fee,
    'profit', m.revenue - m.platform_fee,
    'summary', jsonb_build_object(
      'seatsTotal', t.seats_total,
      'available', t.available,
      'held', t.held,
      'sold', t.sold,
      'checkedIn', m.checked_in
    ),
    'zones', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', zr.zone_id,
          'name', zr.zone_name,
          'code', zr.zone_code,
          'zoneType', zr.zone_type,
          'capacity', zr.zone_capacity,
          'price', zr.price,
          'isPriced', zr.is_priced,
          'seatsTotal', zr.seats_total,
          'available', zr.seats_available,
          'held', zr.seats_held,
          'sold', zr.seats_sold
        )
        ORDER BY zr.zone_name
      )
      FROM zone_rows zr
    ), '[]'::jsonb),
    'seats', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', sr.id,
          'zoneId', sr.zone_id,
          'rowLabel', sr.row_label,
          'seatNumber', sr.seat_number,
          'seatLabel', sr.seat_label,
          'seatType', sr.seat_type,
          'status', sr.seat_status,
          'checkedIn', sr.checked_in
        )
        ORDER BY sr.zone_name, sr.row_label, sr.seat_number
      )
      FROM seat_rows sr
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM totals t, money m;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_match_seat_map(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_match_seat_map(uuid, uuid)
  TO authenticated;

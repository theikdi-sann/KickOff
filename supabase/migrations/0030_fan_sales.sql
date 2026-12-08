-- ============================================================================
-- 0030: FAN SALES CORE — CATALOG, SEAT MAP, ORDER HOLDS, EXPIRY
-- ============================================================================
-- The fan app cannot read zones, prices or other fans' tickets (all
-- staff-only), and orders/tickets have no INSERT policies. This migration adds
-- a narrow SECURITY DEFINER sales surface instead of broadening RLS:
--
--   * fan_match_catalog(tenant)          — sellable matches + availability
--   * fan_match_sales(tenant, match)     — one consistent seat-map snapshot
--   * create_order(tenant, match, seats) — atomically holds seats
--   * cancel_my_order(order)             — releases the caller's hold
--   * expire_stale_orders(tenant, match) — TTL sweep (lazy + pg_cron)
--   * confirm_order_paid(order, pi)      — service-role payment settlement
--
-- A hold is a PENDING order plus HELD tickets. `orders.expires_at` is the TTL;
-- `uq_match_seat_active` remains the concurrency truth that prevents a seat
-- from being sold twice. Prices always come from `match_zone_prices`.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Configuration + idempotency
-- ---------------------------------------------------------------------------
ALTER TABLE public.tenants
  ADD COLUMN hold_ttl_minutes int NOT NULL DEFAULT 15;

ALTER TABLE public.tenants
  ADD CONSTRAINT tenants_hold_ttl_minutes_check
  CHECK (hold_ttl_minutes BETWEEN 5 AND 30);

ALTER TABLE public.orders
  ADD COLUMN idempotency_key uuid;

CREATE UNIQUE INDEX uq_orders_fan_idempotency
  ON public.orders (tenant_id, fan_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX idx_tickets_fan_match_status
  ON public.tickets (tenant_id, fan_id, match_id, status);

-- ---------------------------------------------------------------------------
-- TTL sweep: PENDING orders past expires_at -> EXPIRED, their HELD tickets too
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.expire_stale_orders(
  p_tenant_id uuid,
  p_match_id uuid DEFAULT NULL
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ticket_count int;
BEGIN
  WITH expired AS (
    UPDATE public.orders o
       SET status = 'EXPIRED'
     WHERE o.tenant_id = p_tenant_id
       AND o.status = 'PENDING'
       AND o.expires_at <= now()
       AND (
         p_match_id IS NULL
         OR EXISTS (
           SELECT 1
           FROM public.tickets t
           WHERE t.tenant_id = o.tenant_id
             AND t.order_id = o.id
             AND t.match_id = p_match_id
         )
       )
    RETURNING o.id
  )
  UPDATE public.tickets t
     SET status = 'EXPIRED'
   WHERE t.tenant_id = p_tenant_id
     AND t.status = 'HELD'
     AND t.order_id IN (SELECT id FROM expired);

  GET DIAGNOSTICS v_ticket_count = ROW_COUNT;
  RETURN v_ticket_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_orders(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_orders(uuid, uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- Discovery: published home fixtures with priced, seat-backed zones
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fan_match_catalog(p_tenant_id uuid)
RETURNS TABLE (
  match_id uuid,
  venue_id uuid,
  venue_name text,
  venue_city text,
  opponent text,
  opponent_short text,
  opponent_logo_url text,
  competition text,
  season text,
  kick_off_at timestamptz,
  sales_open_at timestamptz,
  sales_close_at timestamptz,
  gates_open_at timestamptz,
  currency text,
  min_price numeric,
  max_price numeric,
  seats_total bigint,
  seats_available bigint,
  is_on_sale boolean,
  server_time timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.expire_stale_orders(p_tenant_id, NULL);

  RETURN QUERY
  WITH priced AS (
    SELECT pz.match_id, pz.zone_id, pz.price
    FROM public.match_zone_prices pz
    JOIN public.zones z
      ON z.tenant_id = pz.tenant_id
     AND z.id = pz.zone_id
    WHERE pz.tenant_id = p_tenant_id
      AND pz.is_active
  ),
  totals AS (
    SELECT p.match_id, count(s.id) AS seats_total
    FROM priced p
    JOIN public.seats s
      ON s.tenant_id = p_tenant_id
     AND s.zone_id = p.zone_id
     AND s.is_active
    GROUP BY p.match_id
  ),
  live AS (
    SELECT t.match_id, count(*) AS taken
    FROM public.tickets t
    JOIN public.orders o
      ON o.tenant_id = t.tenant_id
     AND o.id = t.order_id
    WHERE t.tenant_id = p_tenant_id
      AND t.status IN ('HELD', 'VALID', 'CHECKED_IN')
      AND (t.status <> 'HELD' OR (o.status = 'PENDING' AND o.expires_at > now()))
    GROUP BY t.match_id
  )
  SELECT
    m.id,
    m.venue_id,
    v.name,
    v.city,
    m.opponent,
    m.opponent_short,
    m.opponent_logo_url,
    m.competition,
    m.season,
    m.kick_off_at,
    m.sales_open_at,
    m.sales_close_at,
    m.gates_open_at,
    t.currency,
    pr.min_price,
    pr.max_price,
    st.seats_total,
    greatest(st.seats_total - coalesce(lv.taken, 0), 0),
    (
      m.status = 'SCHEDULED'
      AND m.is_home_game
      AND m.sales_open_at IS NOT NULL
      AND m.sales_close_at IS NOT NULL
      AND now() >= m.sales_open_at
      AND now() < m.sales_close_at
      AND now() < m.kick_off_at
    ),
    now()
  FROM public.matches m
  JOIN public.venues v
    ON v.tenant_id = m.tenant_id
   AND v.id = m.venue_id
  JOIN public.tenants t
    ON t.id = m.tenant_id
   AND t.status = 'ACTIVE'
  JOIN LATERAL (
    SELECT min(p.price) AS min_price, max(p.price) AS max_price
    FROM priced p
    WHERE p.match_id = m.id
  ) pr ON pr.min_price IS NOT NULL
  JOIN totals st
    ON st.match_id = m.id
   AND st.seats_total > 0
  LEFT JOIN live lv
    ON lv.match_id = m.id
  WHERE m.tenant_id = p_tenant_id
    AND m.status = 'SCHEDULED'
    AND m.is_home_game
    AND m.venue_id IS NOT NULL
    AND m.kick_off_at > now()
  ORDER BY m.kick_off_at;
END;
$$;

REVOKE ALL ON FUNCTION public.fan_match_catalog(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fan_match_catalog(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Match detail + seat map, in one consistent snapshot
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fan_match_sales(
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
  v_fan_id uuid;
  v_match public.matches%ROWTYPE;
  v_venue public.venues%ROWTYPE;
  v_currency text;
  v_is_on_sale boolean;
  v_sales_state text;
  v_result jsonb;
BEGIN
  PERFORM public.expire_stale_orders(p_tenant_id, p_match_id);

  SELECT f.id INTO v_fan_id
  FROM public.fans f
  WHERE f.tenant_id = p_tenant_id
    AND f.profile_id = auth.uid();

  SELECT m.* INTO v_match
  FROM public.matches m
  WHERE m.tenant_id = p_tenant_id
    AND m.id = p_match_id;

  IF NOT FOUND
     OR v_match.status <> 'SCHEDULED'
     OR NOT v_match.is_home_game
     OR v_match.venue_id IS NULL THEN
    RAISE EXCEPTION 'Match not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT v.* INTO v_venue
  FROM public.venues v
  WHERE v.tenant_id = p_tenant_id
    AND v.id = v_match.venue_id;

  SELECT t.currency INTO v_currency
  FROM public.tenants t
  WHERE t.id = p_tenant_id
    AND t.status = 'ACTIVE';

  IF v_currency IS NULL THEN
    RAISE EXCEPTION 'Club not found or inactive'
      USING ERRCODE = 'P0002';
  END IF;

  v_is_on_sale := (
    v_match.sales_open_at IS NOT NULL
    AND v_match.sales_close_at IS NOT NULL
    AND v_now >= v_match.sales_open_at
    AND v_now < v_match.sales_close_at
    AND v_now < v_match.kick_off_at
  );

  v_sales_state := CASE
    WHEN v_now < coalesce(v_match.sales_open_at, v_match.kick_off_at) THEN 'UPCOMING'
    WHEN NOT v_is_on_sale THEN 'CLOSED'
    ELSE 'OPEN'
  END;

  WITH priced AS (
    SELECT pz.zone_id, pz.price
    FROM public.match_zone_prices pz
    WHERE pz.tenant_id = p_tenant_id
      AND pz.match_id = p_match_id
      AND pz.is_active
  ),
  live AS (
    SELECT t.seat_id, t.status, t.fan_id, o.expires_at
    FROM public.tickets t
    JOIN public.orders o
      ON o.tenant_id = t.tenant_id
     AND o.id = t.order_id
    WHERE t.tenant_id = p_tenant_id
      AND t.match_id = p_match_id
      AND t.status IN ('HELD', 'VALID', 'CHECKED_IN')
      AND (t.status <> 'HELD' OR (o.status = 'PENDING' AND o.expires_at > v_now))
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
      CASE
        WHEN lv.seat_id IS NULL THEN 'AVAILABLE'
        WHEN lv.status = 'HELD' THEN 'HELD'
        ELSE 'SOLD'
      END AS seat_status,
      (lv.fan_id IS NOT NULL AND lv.fan_id = v_fan_id) AS is_mine,
      lv.expires_at AS hold_expires_at
    FROM priced pz
    JOIN public.zones z
      ON z.tenant_id = p_tenant_id
     AND z.id = pz.zone_id
     AND z.venue_id = v_match.venue_id
    JOIN public.seats s
      ON s.tenant_id = p_tenant_id
     AND s.zone_id = z.id
     AND s.is_active
    LEFT JOIN live lv
      ON lv.seat_id = s.id
  ),
  zone_rows AS (
    SELECT
      sr.zone_id,
      sr.zone_name,
      sr.zone_code,
      sr.zone_type,
      sr.zone_capacity,
      sr.price,
      count(*) AS seats_total,
      count(*) FILTER (WHERE sr.seat_status = 'AVAILABLE') AS seats_available
    FROM seat_rows sr
    GROUP BY
      sr.zone_id, sr.zone_name, sr.zone_code, sr.zone_type,
      sr.zone_capacity, sr.price
  )
  SELECT jsonb_build_object(
    'serverTime', v_now,
    'currency', v_currency,
    'match', jsonb_build_object(
      'id', v_match.id,
      'venueId', v_match.venue_id,
      'venueName', v_venue.name,
      'venueCity', v_venue.city,
      'opponent', v_match.opponent,
      'opponentShort', v_match.opponent_short,
      'opponentLogoUrl', v_match.opponent_logo_url,
      'competition', v_match.competition,
      'season', v_match.season,
      'kickOffAt', v_match.kick_off_at,
      'gatesOpenAt', v_match.gates_open_at,
      'salesOpenAt', v_match.sales_open_at,
      'salesCloseAt', v_match.sales_close_at,
      'status', v_match.status,
      'isOnSale', v_is_on_sale,
      'salesState', v_sales_state
    ),
    'zones', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', zr.zone_id,
          'name', zr.zone_name,
          'code', zr.zone_code,
          'zoneType', zr.zone_type,
          'price', zr.price,
          'capacity', zr.zone_capacity,
          'seatsTotal', zr.seats_total,
          'seatsAvailable', zr.seats_available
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
          'price', sr.price,
          'status', sr.seat_status,
          'isMine', sr.is_mine,
          'holdExpiresAt', sr.hold_expires_at
        )
        ORDER BY sr.zone_name, sr.row_label, sr.seat_number
      )
      FROM seat_rows sr
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.fan_match_sales(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fan_match_sales(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Create an order and hold its seats
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_order(
  p_tenant_id uuid,
  p_match_id uuid,
  p_seat_ids uuid[],
  p_idempotency_key uuid DEFAULT NULL
)
RETURNS TABLE (
  order_id uuid,
  order_number text,
  order_status public.order_status,
  expires_at timestamptz,
  currency text,
  subtotal numeric,
  platform_fee numeric,
  total numeric,
  ticket_ids uuid[],
  seat_labels text[]
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz := now();
  v_fan_id uuid;
  v_match public.matches%ROWTYPE;
  v_currency text;
  v_hold_minutes int;
  v_seat_count int;
  v_valid_count int;
  v_fan_ticket_count int;
  v_subtotal numeric(10,2);
  v_existing public.orders%ROWTYPE;
  v_order_id uuid;
  v_order_number text;
  v_expires_at timestamptz;
  v_ticket_id uuid;
  v_ticket_ids uuid[] := '{}';
  v_seat_labels text[] := '{}';
  v_seat record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: sign-in required'
      USING ERRCODE = '42501';
  END IF;

  SELECT f.id INTO v_fan_id
  FROM public.fans f
  WHERE f.tenant_id = p_tenant_id
    AND f.profile_id = auth.uid()
    AND f.status = 'ACTIVE'
    AND (f.suspended_until IS NULL OR f.suspended_until <= v_now);

  IF v_fan_id IS NULL THEN
    RAISE EXCEPTION 'An active supporter account is required'
      USING ERRCODE = '42501';
  END IF;

  -- One checkout at a time per match keeps the seat/expiry checks coherent.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_match_id::text, 0)
  );

  PERFORM public.expire_stale_orders(p_tenant_id, p_match_id);

  SELECT t.currency, t.hold_ttl_minutes
    INTO v_currency, v_hold_minutes
  FROM public.tenants t
  WHERE t.id = p_tenant_id
    AND t.status = 'ACTIVE';

  IF v_currency IS NULL THEN
    RAISE EXCEPTION 'Club not found or inactive'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT m.* INTO v_match
  FROM public.matches m
  WHERE m.tenant_id = p_tenant_id
    AND m.id = p_match_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_match.status <> 'SCHEDULED'
     OR NOT v_match.is_home_game
     OR v_match.venue_id IS NULL THEN
    RAISE EXCEPTION 'This match is not on sale'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_match.sales_open_at IS NULL
     OR v_match.sales_close_at IS NULL
     OR v_now < v_match.sales_open_at
     OR v_now >= v_match.sales_close_at
     OR v_now >= v_match.kick_off_at THEN
    RAISE EXCEPTION 'Ticket sales are closed for this match'
      USING ERRCODE = 'P0001';
  END IF;

  IF p_seat_ids IS NULL OR cardinality(p_seat_ids) = 0 THEN
    RAISE EXCEPTION 'Select at least one seat'
      USING ERRCODE = '22023';
  END IF;

  IF cardinality(p_seat_ids) > 6 THEN
    RAISE EXCEPTION 'At most 6 seats can be booked at once'
      USING ERRCODE = '22023';
  END IF;

  IF cardinality(p_seat_ids) <> (
    SELECT count(DISTINCT seat_id)
    FROM unnest(p_seat_ids) AS seat_id
  ) THEN
    RAISE EXCEPTION 'Duplicate seats are not allowed'
      USING ERRCODE = '22023';
  END IF;

  -- Idempotent replay: one key can only ever create one order.
  IF p_idempotency_key IS NOT NULL THEN
    SELECT o.* INTO v_existing
    FROM public.orders o
    WHERE o.tenant_id = p_tenant_id
      AND o.fan_id = v_fan_id
      AND o.idempotency_key = p_idempotency_key;

    IF FOUND THEN
      RETURN QUERY
      SELECT
        v_existing.id,
        v_existing.order_number,
        v_existing.status,
        v_existing.expires_at,
        v_existing.currency,
        v_existing.subtotal,
        v_existing.platform_fee,
        v_existing.total,
        coalesce((
          SELECT array_agg(t.id ORDER BY s.row_label, s.seat_number)
          FROM public.tickets t
          JOIN public.seats s
            ON s.tenant_id = t.tenant_id
           AND s.id = t.seat_id
          WHERE t.tenant_id = v_existing.tenant_id
            AND t.order_id = v_existing.id
        ), '{}'::uuid[]),
        coalesce((
          SELECT array_agg(s.seat_label ORDER BY s.row_label, s.seat_number)
          FROM public.tickets t
          JOIN public.seats s
            ON s.tenant_id = t.tenant_id
           AND s.id = t.seat_id
          WHERE t.tenant_id = v_existing.tenant_id
            AND t.order_id = v_existing.id
        ), '{}'::text[]);
      RETURN;
    END IF;
  END IF;

  -- Lock the chosen seat rows before validating availability.
  PERFORM 1
  FROM public.seats s
  WHERE s.tenant_id = p_tenant_id
    AND s.id = ANY(p_seat_ids)
  FOR UPDATE;

  SELECT count(*) INTO v_seat_count
  FROM public.seats s
  WHERE s.tenant_id = p_tenant_id
    AND s.id = ANY(p_seat_ids);

  IF v_seat_count <> cardinality(p_seat_ids) THEN
    RAISE EXCEPTION 'One or more selected seats do not exist'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*) INTO v_valid_count
  FROM public.seats s
  JOIN public.zones z
    ON z.tenant_id = s.tenant_id
   AND z.id = s.zone_id
  JOIN public.match_zone_prices pz
    ON pz.tenant_id = s.tenant_id
   AND pz.zone_id = s.zone_id
   AND pz.match_id = p_match_id
   AND pz.is_active
  WHERE s.tenant_id = p_tenant_id
    AND s.id = ANY(p_seat_ids)
    AND s.is_active
    AND z.venue_id = v_match.venue_id;

  IF v_valid_count <> cardinality(p_seat_ids) THEN
    RAISE EXCEPTION 'Selected seats are not available for this match'
      USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.tickets t
    WHERE t.tenant_id = p_tenant_id
      AND t.match_id = p_match_id
      AND t.seat_id = ANY(p_seat_ids)
      AND t.status IN ('HELD', 'VALID', 'CHECKED_IN')
  ) THEN
    RAISE EXCEPTION 'One or more selected seats are no longer available'
      USING ERRCODE = '23505';
  END IF;

  SELECT count(*) INTO v_fan_ticket_count
  FROM public.tickets t
  WHERE t.tenant_id = p_tenant_id
    AND t.fan_id = v_fan_id
    AND t.match_id = p_match_id
    AND t.status IN ('HELD', 'VALID', 'CHECKED_IN');

  IF v_fan_ticket_count + cardinality(p_seat_ids) > 6 THEN
    RAISE EXCEPTION 'A supporter can hold at most 6 tickets per match'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT coalesce(sum(pz.price), 0) INTO v_subtotal
  FROM public.seats s
  JOIN public.zones z
    ON z.tenant_id = s.tenant_id
   AND z.id = s.zone_id
  JOIN public.match_zone_prices pz
    ON pz.tenant_id = s.tenant_id
   AND pz.zone_id = s.zone_id
   AND pz.match_id = p_match_id
   AND pz.is_active
  WHERE s.tenant_id = p_tenant_id
    AND s.id = ANY(p_seat_ids)
    AND s.is_active
    AND z.venue_id = v_match.venue_id;

  v_expires_at := v_now + pg_catalog.make_interval(mins => v_hold_minutes);
  v_order_number :=
    'KO-' || to_char(v_now, 'YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  INSERT INTO public.orders AS o (
    tenant_id, fan_id, order_number, status, currency,
    subtotal, platform_fee, total, expires_at, idempotency_key
  )
  VALUES (
    p_tenant_id, v_fan_id, v_order_number, 'PENDING', v_currency,
    v_subtotal, 0, v_subtotal, v_expires_at, p_idempotency_key
  )
  ON CONFLICT (tenant_id, fan_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL
  DO NOTHING
  RETURNING o.id, o.expires_at INTO v_order_id, v_expires_at;

  -- Concurrent replay of the same key: return the winner's order.
  IF v_order_id IS NULL THEN
    SELECT o.* INTO v_existing
    FROM public.orders o
    WHERE o.tenant_id = p_tenant_id
      AND o.fan_id = v_fan_id
      AND o.idempotency_key = p_idempotency_key;

    RETURN QUERY
    SELECT
      v_existing.id,
      v_existing.order_number,
      v_existing.status,
      v_existing.expires_at,
      v_existing.currency,
      v_existing.subtotal,
      v_existing.platform_fee,
      v_existing.total,
      coalesce((
        SELECT array_agg(t.id ORDER BY s.row_label, s.seat_number)
        FROM public.tickets t
        JOIN public.seats s
          ON s.tenant_id = t.tenant_id
         AND s.id = t.seat_id
        WHERE t.tenant_id = v_existing.tenant_id
          AND t.order_id = v_existing.id
      ), '{}'::uuid[]),
      coalesce((
        SELECT array_agg(s.seat_label ORDER BY s.row_label, s.seat_number)
        FROM public.tickets t
        JOIN public.seats s
          ON s.tenant_id = t.tenant_id
         AND s.id = t.seat_id
        WHERE t.tenant_id = v_existing.tenant_id
          AND t.order_id = v_existing.id
      ), '{}'::text[]);
    RETURN;
  END IF;

  FOR v_seat IN
    SELECT s.id, s.seat_label, pz.price
    FROM public.seats s
    JOIN public.zones z
      ON z.tenant_id = s.tenant_id
     AND z.id = s.zone_id
    JOIN public.match_zone_prices pz
      ON pz.tenant_id = s.tenant_id
     AND pz.zone_id = s.zone_id
     AND pz.match_id = p_match_id
     AND pz.is_active
    WHERE s.tenant_id = p_tenant_id
      AND s.id = ANY(p_seat_ids)
      AND s.is_active
      AND z.venue_id = v_match.venue_id
    ORDER BY z.name, s.row_label, s.seat_number
  LOOP
    INSERT INTO public.tickets (
      tenant_id, order_id, match_id, seat_id, fan_id, price, status
    )
    VALUES (
      p_tenant_id, v_order_id, p_match_id, v_seat.id, v_fan_id,
      v_seat.price, 'HELD'
    )
    RETURNING id INTO v_ticket_id;

    v_ticket_ids := array_append(v_ticket_ids, v_ticket_id);
    v_seat_labels := array_append(v_seat_labels, v_seat.seat_label);
  END LOOP;

  RETURN QUERY
  SELECT
    v_order_id,
    v_order_number,
    'PENDING'::public.order_status,
    v_expires_at,
    v_currency,
    v_subtotal,
    0::numeric,
    v_subtotal,
    v_ticket_ids,
    v_seat_labels;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'One or more selected seats are no longer available'
      USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.create_order(uuid, uuid, uuid[], uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_order(uuid, uuid, uuid[], uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Release the caller's pending order (seats return immediately)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_my_order(p_order_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: sign-in required'
      USING ERRCODE = '42501';
  END IF;

  SELECT o.* INTO v_order
  FROM public.orders o
  JOIN public.fans f
    ON f.tenant_id = o.tenant_id
   AND f.id = o.fan_id
  WHERE o.id = p_order_id
    AND f.profile_id = auth.uid()
  FOR UPDATE OF o;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_order.status <> 'PENDING' THEN
    RETURN false;
  END IF;

  UPDATE public.orders
     SET status = 'CANCELLED'
   WHERE tenant_id = v_order.tenant_id
     AND id = v_order.id;

  UPDATE public.tickets
     SET status = 'CANCELLED'
   WHERE tenant_id = v_order.tenant_id
     AND order_id = v_order.id
     AND status = 'HELD';

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_my_order(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_my_order(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Payment settlement (Phase 2 webhook calls this as service_role)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.confirm_order_paid(
  p_tenant_id uuid,
  p_order_id uuid,
  p_payment_intent_id text DEFAULT NULL
)
RETURNS TABLE (
  order_id uuid,
  order_status public.order_status,
  ticket_count int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_ticket_count int;
BEGIN
  SELECT o.* INTO v_order
  FROM public.orders o
  WHERE o.tenant_id = p_tenant_id
    AND o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_order.status = 'PAID' THEN
    SELECT count(*) INTO v_ticket_count
    FROM public.tickets t
    WHERE t.tenant_id = p_tenant_id
      AND t.order_id = p_order_id
      AND t.status IN ('VALID', 'CHECKED_IN');
    RETURN QUERY SELECT v_order.id, 'PAID'::public.order_status, v_ticket_count;
    RETURN;
  END IF;

  IF v_order.status <> 'PENDING' THEN
    RETURN QUERY SELECT v_order.id, v_order.status, 0;
    RETURN;
  END IF;

  IF v_order.expires_at <= now() THEN
    UPDATE public.orders
       SET status = 'EXPIRED'
     WHERE tenant_id = p_tenant_id
       AND id = p_order_id;

    UPDATE public.tickets AS t
       SET status = 'EXPIRED'
     WHERE t.tenant_id = p_tenant_id
       AND t.order_id = p_order_id
       AND t.status = 'HELD';

    RETURN QUERY SELECT v_order.id, 'EXPIRED'::public.order_status, 0;
    RETURN;
  END IF;

  IF v_order.stripe_payment_intent_id IS NOT NULL
     AND p_payment_intent_id IS NOT NULL
     AND v_order.stripe_payment_intent_id <> p_payment_intent_id THEN
    RAISE EXCEPTION 'Payment intent does not match this order'
      USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.orders
     SET status = 'PAID',
         paid_at = now(),
         stripe_payment_intent_id = coalesce(
           stripe_payment_intent_id,
           p_payment_intent_id
         )
   WHERE tenant_id = p_tenant_id
     AND id = p_order_id;

  UPDATE public.tickets AS t
     SET status = 'VALID',
         qr_token = encode(extensions.gen_random_bytes(16), 'hex')
   WHERE t.tenant_id = p_tenant_id
     AND t.order_id = p_order_id
     AND t.status = 'HELD';

  GET DIAGNOSTICS v_ticket_count = ROW_COUNT;

  IF v_ticket_count = 0 THEN
    RAISE EXCEPTION 'Order has no held tickets to confirm'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY SELECT v_order.id, 'PAID'::public.order_status, v_ticket_count;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_order_paid(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_order_paid(uuid, uuid, text) TO service_role;

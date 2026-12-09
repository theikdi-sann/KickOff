-- ============================================================================
-- KICKOFF LOCAL SEED
-- ============================================================================
-- Reproducible demo data for `supabase db reset`: one club, one sellable
-- fixture, 300 seated places and the fan account referenced by the mobile
-- build's EXPO_PUBLIC_DEMO_* variables.
--
-- Idempotent: safe to run more than once against the same database. It only
-- creates the fixture when the club has no matches yet, so applying it to a
-- working dev database does not add a duplicate home game.
-- ============================================================================

DO $seed$
DECLARE
  v_tenant uuid;
  v_venue uuid;
  v_zone_a uuid;
  v_zone_b uuid;
  v_match uuid;
  v_profile uuid := 'ce8ce0ff-5185-48f7-bed1-566a20379861';
  v_kickoff timestamptz := now() + interval '14 days';
BEGIN
  -- 1. Club -----------------------------------------------------------------
  INSERT INTO public.tenants (
    name, slug, contact_email, support_email,
    currency, locale, timezone, primary_color, status, country
  )
  VALUES (
    'Buriram FC', 'buriram-fc', 'tickets@buriram-fc.test', 'support@buriram-fc.test',
    'THB', 'en-GB', 'Asia/Bangkok', '#0B6B3A', 'ACTIVE', 'TH'
  )
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO v_tenant FROM public.tenants WHERE slug = 'buriram-fc';

  -- 2. Venue + zones --------------------------------------------------------
  INSERT INTO public.venues (
    tenant_id, name, city, address, capacity, is_home, is_default, status
  )
  VALUES (
    v_tenant, 'Krirk Stadium', 'Buriram', 'Buriram, Thailand',
    300, true, true, 'ACTIVE'
  )
  ON CONFLICT (tenant_id, name) DO NOTHING;

  SELECT id INTO v_venue
  FROM public.venues
  WHERE tenant_id = v_tenant AND name = 'Krirk Stadium';

  INSERT INTO public.zones (
    tenant_id, venue_id, name, code, zone_type, capacity,
    rows_count, seats_per_row, start_row
  )
  VALUES
    (v_tenant, v_venue, 'Zone A', 'ZA', 'SEATED', 100, 10, 10, 'A'),
    (v_tenant, v_venue, 'Zone B', 'ZB', 'SEATED', 200, 10, 20, 'K')
  ON CONFLICT (tenant_id, venue_id, name) DO NOTHING;

  SELECT id INTO v_zone_a
  FROM public.zones
  WHERE tenant_id = v_tenant AND venue_id = v_venue AND code = 'ZA';

  SELECT id INTO v_zone_b
  FROM public.zones
  WHERE tenant_id = v_tenant AND venue_id = v_venue AND code = 'ZB';

  -- 3. Seats (Zone A: A1–J10, Zone B: K1–T20) -------------------------------
  INSERT INTO public.seats (
    tenant_id, zone_id, row_label, seat_number, seat_label,
    seat_type, is_active, pos_x, pos_y
  )
  SELECT
    v_tenant,
    v_zone_a,
    chr(64 + v_row),
    v_seat,
    chr(64 + v_row) || v_seat::text,
    'STANDARD',
    true,
    v_seat,
    v_row
  FROM generate_series(1, 10) AS v_row
  CROSS JOIN generate_series(1, 10) AS v_seat
  ON CONFLICT (tenant_id, zone_id, row_label, seat_number) DO NOTHING;

  INSERT INTO public.seats (
    tenant_id, zone_id, row_label, seat_number, seat_label,
    seat_type, is_active, pos_x, pos_y
  )
  SELECT
    v_tenant,
    v_zone_b,
    chr(64 + 10 + v_row),
    v_seat,
    chr(64 + 10 + v_row) || v_seat::text,
    'STANDARD',
    true,
    v_seat,
    v_row
  FROM generate_series(1, 10) AS v_row
  CROSS JOIN generate_series(1, 20) AS v_seat
  ON CONFLICT (tenant_id, zone_id, row_label, seat_number) DO NOTHING;

  -- 4. Gates ---------------------------------------------------------------
  INSERT INTO public.gates (tenant_id, zone_id, name, code)
  VALUES
    (v_tenant, v_zone_a, 'Gate A', 'GA'),
    (v_tenant, v_zone_b, 'Gate B', 'GB')
  ON CONFLICT (tenant_id, zone_id, name) DO NOTHING;

  -- 5. One sellable home fixture (only when the club has no matches) --------
  IF NOT EXISTS (
    SELECT 1 FROM public.matches WHERE tenant_id = v_tenant
  ) THEN
    INSERT INTO public.matches (
      tenant_id, venue_id, competition, season, opponent, opponent_short,
      is_home_game, kick_off_at, gates_open_at, sales_open_at, sales_close_at,
      status
    )
    VALUES (
      v_tenant, v_venue, 'Thai League 1', '2026/27', 'Seed United', 'SUN',
      true, v_kickoff, v_kickoff - interval '2 hours',
      now() - interval '1 day', v_kickoff - interval '2 hours',
      'SCHEDULED'
    )
    RETURNING id INTO v_match;

    INSERT INTO public.match_zone_prices (tenant_id, match_id, zone_id, price, is_active)
    VALUES
      (v_tenant, v_match, v_zone_a, 100.00, true),
      (v_tenant, v_match, v_zone_b, 300.00, true);
  END IF;

  -- 6. Demo fan account ----------------------------------------------------
  -- GoTrue scans the token columns as non-null strings, and hosted projects do
  -- not always default them. Supply empty strings so a freshly reset project
  -- can list and sign in users immediately.
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token,
    reauthentication_token,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_profile,
    'authenticated',
    'authenticated',
    'John@kickoff.fan',
    extensions.crypt('JohnFanPassword123', extensions.gen_salt('bf')),
    now(),
    '', '', '', '', '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object(
      'sub', v_profile,
      'email', 'John@kickoff.fan',
      'full_name', 'John',
      'email_verified', true,
      'phone_verified', false
    ),
    now(),
    now()
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO auth.identities (
    provider_id, user_id, identity_data, provider
  )
  VALUES (
    v_profile::text,
    v_profile,
    jsonb_build_object(
      'sub', v_profile,
      'email', 'John@kickoff.fan',
      'full_name', 'John',
      'email_verified', true,
      'phone_verified', false
    ),
    'email'
  )
  ON CONFLICT (provider_id, provider) DO NOTHING;

  -- The profile is created by the on_auth_user_created trigger. The fan row
  -- is what the sales RPCs use for ownership.
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_profile) THEN
    INSERT INTO public.fans (tenant_id, profile_id, status)
    VALUES (v_tenant, v_profile, 'ACTIVE')
    ON CONFLICT (tenant_id, profile_id) DO NOTHING;
  END IF;
END;
$seed$;

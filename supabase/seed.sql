-- ============================================================================
-- LOCAL / DEMO SEED
-- ============================================================================
-- Creates one demo club with:
--   * a platform SUPER_ADMIN
--   * a club owner (tenant admin), a manager and a gate scanner
--   * two fans
--   * one venue with three zones and four gates
--
-- All accounts use the password: KickOff123!
-- The club slug is `demo-fc`.
--
-- This file runs automatically on `supabase db reset` and is safe to re-run:
-- every row has a fixed id and uses ON CONFLICT DO NOTHING.
-- ============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- Demo accounts
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE demo_users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  phone text
) ON COMMIT DROP;

INSERT INTO demo_users (id, email, full_name, phone)
VALUES
  ('a0000000-0000-4000-8000-000000000001', 'platform@kickoff.dev', 'Platform Admin', '+660000000001'),
  ('a0000000-0000-4000-8000-000000000002', 'demo.admin@kickoff.dev', 'Demo Club Owner', '+660000000002'),
  ('a0000000-0000-4000-8000-000000000003', 'demo.manager@kickoff.dev', 'Demo Club Manager', '+660000000003'),
  ('a0000000-0000-4000-8000-000000000004', 'demo.scanner@kickoff.dev', 'Demo Gate Scanner', '+660000000004'),
  ('a0000000-0000-4000-8000-000000000005', 'demo.fan1@kickoff.dev', 'Demo Fan One', '+660000000005'),
  ('a0000000-0000-4000-8000-000000000006', 'demo.fan2@kickoff.dev', 'Demo Fan Two', '+660000000006');

INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
SELECT
  '00000000-0000-0000-0000-000000000000',
  u.id,
  'authenticated',
  'authenticated',
  u.email,
  extensions.crypt('KickOff123!', extensions.gen_salt('bf')),
  now(),
  now(),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('full_name', u.full_name, 'phone', u.phone),
  '', '', '', ''
FROM demo_users u
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth.identities (
  provider_id, user_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
SELECT
  u.id::text,
  u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email',
  now(), now(), now()
FROM demo_users u
ON CONFLICT (provider_id, provider) DO NOTHING;

-- The auth trigger normally creates these; insert explicitly so the seed also
-- works if the trigger is unavailable.
INSERT INTO public.profiles (id, email, full_name, phone)
SELECT u.id, u.email, u.full_name, u.phone
FROM demo_users u
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Tenant
-- ---------------------------------------------------------------------------
INSERT INTO public.tenants (
  id, name, slug, contact_email, support_email, website_url,
  currency, locale, timezone, primary_color, status,
  application_fee_bps, country
)
VALUES (
  'd0000000-0000-4000-8000-000000000001',
  'Kickoff Demo FC',
  'demo-fc',
  'hello@demofc.kickoff.dev',
  'support@demofc.kickoff.dev',
  'https://demofc.kickoff.dev',
  'THB',
  'en-GB',
  'Asia/Bangkok',
  '#0B6E4F',
  'ACTIVE',
  100,
  'TH'
)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Platform admin
-- ---------------------------------------------------------------------------
INSERT INTO platform.staff (profile_id, role, status)
VALUES ('a0000000-0000-4000-8000-000000000001', 'SUPER_ADMIN', 'ACTIVE')
ON CONFLICT (profile_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Club roles
-- ---------------------------------------------------------------------------
INSERT INTO public.roles (id, tenant_id, role_code, role_name, is_active)
VALUES
  ('d0000000-0000-4000-8000-000000000030', 'd0000000-0000-4000-8000-000000000001', 'CLUB_OWNER', 'Club Owner', true),
  ('d0000000-0000-4000-8000-000000000031', 'd0000000-0000-4000-8000-000000000001', 'CLUB_MANAGER', 'Club Manager', true),
  ('d0000000-0000-4000-8000-000000000032', 'd0000000-0000-4000-8000-000000000001', 'GATE_SCANNER', 'Gate Scanner', true)
ON CONFLICT (id) DO NOTHING;

-- Owner: every capability.
INSERT INTO public.role_capabilities (role_id, capability_id)
SELECT 'd0000000-0000-4000-8000-000000000030', c.id
FROM public.capabilities c
WHERE c.is_active
ON CONFLICT (role_id, capability_id) DO NOTHING;

-- Manager: everything except managing staff.
INSERT INTO public.role_capabilities (role_id, capability_id)
SELECT 'd0000000-0000-4000-8000-000000000031', c.id
FROM public.capabilities c
WHERE c.is_active
  AND c.capability_code <> 'MANAGE_STAFF'
ON CONFLICT (role_id, capability_id) DO NOTHING;

-- Scanner: gate check-in only. No order, revenue or back-office access.
INSERT INTO public.role_capabilities (role_id, capability_id)
SELECT 'd0000000-0000-4000-8000-000000000032', c.id
FROM public.capabilities c
WHERE c.is_active
  AND c.capability_code = 'SCAN_TICKETS'
ON CONFLICT (role_id, capability_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Club staff
-- ---------------------------------------------------------------------------
INSERT INTO public.staff (id, tenant_id, profile_id, full_name, phone, employment_status)
VALUES
  ('d0000000-0000-4000-8000-000000000040', 'd0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'Demo Club Owner', '+660000000002', 'ACTIVE'),
  ('d0000000-0000-4000-8000-000000000041', 'd0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003', 'Demo Club Manager', '+660000000003', 'ACTIVE'),
  ('d0000000-0000-4000-8000-000000000042', 'd0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'Demo Gate Scanner', '+660000000004', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.staff_roles (tenant_id, staff_id, role_id, start_date, assignment_status)
VALUES
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000040', 'd0000000-0000-4000-8000-000000000030', '2026-01-01 00:00:00+00', 'ACTIVE'),
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000041', 'd0000000-0000-4000-8000-000000000031', '2026-01-01 00:00:00+00', 'ACTIVE'),
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000042', 'd0000000-0000-4000-8000-000000000032', '2026-01-01 00:00:00+00', 'ACTIVE')
ON CONFLICT (tenant_id, staff_id, role_id, start_date) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Fans
-- ---------------------------------------------------------------------------
INSERT INTO public.fans (id, tenant_id, profile_id, status)
VALUES
  ('d0000000-0000-4000-8000-000000000050', 'd0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000005', 'ACTIVE'),
  ('d0000000-0000-4000-8000-000000000051', 'd0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000006', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Venue, zones and gates
-- ---------------------------------------------------------------------------
INSERT INTO public.venues (
  tenant_id, id, name, city, address, capacity, is_home, is_default, status
)
VALUES (
  'd0000000-0000-4000-8000-000000000001',
  'd0000000-0000-4000-8000-000000000010',
  'Demo Arena',
  'Bangkok',
  '1 Demo Stadium Road',
  1200,
  true,
  true,
  'ACTIVE'
)
ON CONFLICT (tenant_id, id) DO NOTHING;

INSERT INTO public.zones (
  tenant_id, id, venue_id, name, code, zone_type, capacity,
  color, rows_count, seats_per_row, start_row
)
VALUES
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000011', 'd0000000-0000-4000-8000-000000000010', 'North Stand', 'N', 'SEATED', 400, '#0B6E4F', 10, 40, 'A'),
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000012', 'd0000000-0000-4000-8000-000000000010', 'South Stand', 'S', 'SEATED', 400, '#1D4ED8', 10, 40, 'A'),
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000013', 'd0000000-0000-4000-8000-000000000010', 'VIP Box', 'V', 'SEATED', 40, '#B45309', 2, 20, 'A')
ON CONFLICT (tenant_id, id) DO NOTHING;

INSERT INTO public.gates (tenant_id, id, zone_id, name, code, description)
VALUES
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000020', 'd0000000-0000-4000-8000-000000000011', 'North Gate 1', 'NG-1', 'North Stand entry'),
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000021', 'd0000000-0000-4000-8000-000000000011', 'North Gate 2', 'NG-2', 'North Stand entry'),
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000022', 'd0000000-0000-4000-8000-000000000012', 'South Gate', 'SG-1', 'South Stand entry'),
  ('d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000023', 'd0000000-0000-4000-8000-000000000013', 'VIP Gate', 'VG-1', 'VIP Box entry')
ON CONFLICT (tenant_id, id) DO NOTHING;

COMMIT;

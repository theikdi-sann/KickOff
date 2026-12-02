-- ============================================================================
-- 1. ENUMS
-- ============================================================================

CREATE TYPE public.tenant_status AS ENUM ('ACTIVE', 'SUSPENDED', 'DEACTIVATED');
CREATE TYPE public.fan_status AS ENUM ('ACTIVE', 'SUSPENDED', 'DEACTIVATED');
CREATE TYPE public.staff_roles_status AS ENUM ('ACTIVE', 'ENDED', 'PLANNED', 'REVOKED');
CREATE TYPE public.employment_status AS ENUM (
  'PROBATION', 'ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED', 'RESIGNED', 'RETIRED'
);
CREATE TYPE public.building_status AS ENUM ('ACTIVE', 'DEACTIVATED', 'MAINTAINING');
CREATE TYPE public.seat_type AS ENUM (
  'STANDARD', 'WHEELCHAIR', 'COMPANION', 'OBSTRUCTED_VIEW', 'VIP'
);
CREATE TYPE public.match_status AS ENUM (
  'DRAFT', 'SCHEDULED', 'LIVE', 'FINISHED', 'POSTPONED', 'CANCELLED'
);
CREATE TYPE public.order_status AS ENUM (
  'PENDING', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'
);
CREATE TYPE public.ticket_status AS ENUM (
  'HELD', 'VALID', 'CHECKED_IN', 'EXPIRED', 'CANCELLED', 'REFUNDED'
);

-- ============================================================================
-- 2. UTILITY TRIGGER FUNCTION (AUTO-UPDATE updated_at)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. MULTI-TENANCY & IDENTITY
-- ============================================================================

CREATE TABLE public.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  contact_email text,
  contact_phone text,
  support_email text,
  website_url text,

  currency text NOT NULL,
  locale text NOT NULL,
  timezone text NOT NULL,

  logo_url text,
  primary_color text,

  status public.tenant_status NOT NULL DEFAULT 'ACTIVE',
  stripe_account_id text,
  application_fee_bps int4 NOT NULL DEFAULT 0 CHECK (application_fee_bps >= 0),
  onboarded_at timestamptz,
  offboarded_at timestamptz,
  erased_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.fans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,

  status public.fan_status NOT NULL DEFAULT 'ACTIVE',
  suspended_at timestamptz,
  suspended_until timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, profile_id)
);

CREATE TABLE public.staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  full_name text,
  phone text NOT NULL,
  granted_by uuid,
  employment_status public.employment_status NOT NULL DEFAULT 'ACTIVE',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, profile_id),
  FOREIGN KEY (tenant_id, granted_by)
    REFERENCES public.staff(tenant_id, id) ON DELETE SET NULL
);

CREATE TABLE public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  role_code text NOT NULL,
  role_name text,
  is_active boolean NOT NULL DEFAULT false,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, role_code)
);

CREATE TABLE public.staff_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  staff_id uuid NOT NULL,
  role_id uuid NOT NULL,

  start_date timestamptz NOT NULL,
  end_date timestamptz,
  assignment_status public.staff_roles_status NOT NULL DEFAULT 'ACTIVE',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, staff_id, role_id, start_date),
  FOREIGN KEY (tenant_id, staff_id)
    REFERENCES public.staff(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, role_id)
    REFERENCES public.roles(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.capabilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  capability_code text NOT NULL UNIQUE,
  capability_name text,
  description text,
  is_active boolean NOT NULL DEFAULT true,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.role_capabilities (
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  capability_id uuid NOT NULL REFERENCES public.capabilities(id) ON DELETE CASCADE,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (role_id, capability_id)
);

-- ============================================================================
-- 4. VENUES, ZONES, SEATS & GATES
-- ============================================================================

CREATE TABLE public.venues (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  city text NOT NULL,
  address text,
  capacity int,
  is_home boolean NOT NULL DEFAULT false,
  is_default boolean NOT NULL DEFAULT false,
  status public.building_status NOT NULL DEFAULT 'ACTIVE',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, name)
);

CREATE TABLE public.zones (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL,
  name text NOT NULL,
  color text,

  rows_count int,
  seats_per_row int,
  start_row text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, venue_id, name),
  FOREIGN KEY (tenant_id, venue_id)
    REFERENCES public.venues(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.seats (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL,

  row_label text NOT NULL,
  seat_number int NOT NULL,
  seat_label text NOT NULL,

  seat_type public.seat_type NOT NULL DEFAULT 'STANDARD',
  is_active boolean NOT NULL DEFAULT true,

  pos_x int,
  pos_y int,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, zone_id, row_label, seat_number),
  FOREIGN KEY (tenant_id, zone_id)
    REFERENCES public.zones(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE public.gates (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  zone_id uuid NOT NULL,
  name text NOT NULL,
  description text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, zone_id, name),
  FOREIGN KEY (tenant_id, zone_id)
    REFERENCES public.zones(tenant_id, id) ON DELETE CASCADE
);

-- ============================================================================
-- 5. MATCHES, PRICING & GATE OPERATIONS
-- ============================================================================

CREATE TABLE public.matches (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  venue_id uuid, -- nullable for away games

  competition text NOT NULL,
  season text NOT NULL,
  opponent text NOT NULL,
  opponent_short text NOT NULL,
  opponent_logo_url text,
  is_home_game boolean NOT NULL DEFAULT true,

  kick_off_at timestamptz NOT NULL,
  gates_open_at timestamptz,
  sales_open_at timestamptz,
  sales_close_at timestamptz,

  home_score int,
  away_score int,

  status public.match_status NOT NULL DEFAULT 'DRAFT',

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, venue_id)
    REFERENCES public.venues(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.match_zone_prices (
  tenant_id uuid NOT NULL,
  match_id uuid NOT NULL,
  zone_id uuid NOT NULL,

  price decimal(10, 2) NOT NULL CHECK (price >= 0),
  is_active boolean NOT NULL DEFAULT true,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, match_id, zone_id),
  FOREIGN KEY (tenant_id, match_id)
    REFERENCES public.matches(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, zone_id)
    REFERENCES public.zones(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.gate_assignments (
  tenant_id uuid NOT NULL,
  match_id uuid NOT NULL,
  staff_id uuid NOT NULL,
  gate_id uuid NOT NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, match_id, staff_id),
  FOREIGN KEY (tenant_id, match_id)
    REFERENCES public.matches(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, staff_id)
    REFERENCES public.staff(tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, gate_id)
    REFERENCES public.gates(tenant_id, id) ON DELETE RESTRICT
);

-- ============================================================================
-- 6. ORDERS, TICKETS & TICKET CHECK-IN
-- ============================================================================

CREATE TABLE public.orders (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  fan_id uuid NOT NULL,

  order_number text NOT NULL,
  status public.order_status NOT NULL DEFAULT 'PENDING',

  currency text NOT NULL,
  subtotal decimal(10, 2) NOT NULL CHECK (subtotal >= 0),
  platform_fee decimal(10, 2) NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  total decimal(10, 2) NOT NULL CHECK (total >= 0),

  stripe_payment_intent_id text UNIQUE,
  expires_at timestamptz NOT NULL,
  paid_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  UNIQUE (tenant_id, order_number),
  FOREIGN KEY (tenant_id, fan_id)
    REFERENCES public.fans(tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.tickets (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  match_id uuid NOT NULL,
  seat_id uuid NOT NULL,
  fan_id uuid NOT NULL, -- current holder (supports transfers)

  price decimal(10, 2) NOT NULL CHECK (price >= 0),
  status public.ticket_status NOT NULL DEFAULT 'HELD',

  -- Nullable while HELD; populated when payment succeeds and flips to VALID
  qr_token text UNIQUE,
  checked_in_at timestamptz,
  checked_in_by uuid,
  checked_in_gate_id uuid,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  CHECK (status <> 'VALID' OR qr_token IS NOT NULL),
  FOREIGN KEY (tenant_id, order_id)
    REFERENCES public.orders(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, match_id)
    REFERENCES public.matches(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, seat_id)
    REFERENCES public.seats(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, fan_id)
    REFERENCES public.fans(tenant_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, checked_in_by)
    REFERENCES public.staff(tenant_id, id) ON DELETE SET NULL,
  FOREIGN KEY (tenant_id, checked_in_gate_id)
    REFERENCES public.gates(tenant_id, id) ON DELETE SET NULL
);

-- ============================================================================
-- 7. HIDDEN PLATFORM SCHEMA (NOT EXPOSED TO POSTGREST)
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS platform;

CREATE TYPE platform.platform_role AS ENUM (
  'SUPER_ADMIN', 'OPERATIONS', 'FINANCE', 'SUPPORT'
);
CREATE TYPE platform.platform_staff_status AS ENUM (
  'ACTIVE', 'SUSPENDED', 'REVOKED'
);

CREATE TABLE platform.staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role platform.platform_role NOT NULL DEFAULT 'SUPPORT',
  status platform.platform_staff_status NOT NULL DEFAULT 'ACTIVE',
  granted_by uuid REFERENCES platform.staff(id) ON DELETE SET NULL,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform.audit_logs (
-- 6. ORDERS, TICKETS & TICKET CHECK-IN 
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_staff_id uuid NOT NULL REFERENCES platform.staff(id) ON DELETE RESTRICT,
  target_tenant_id uuid REFERENCES public.tenants(id) ON DELETE SET NULL,
  action text NOT NULL,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 8. PERFORMANCE & PARTIAL UNIQUE INDEXES
-- ============================================================================

-- Query performance indexes
CREATE INDEX idx_gate_assignments_match_gate ON public.gate_assignments (tenant_id, match_id, gate_id);
CREATE INDEX idx_matches_status_kickoff ON public.matches (tenant_id, status, kick_off_at);
CREATE INDEX idx_orders_fan_created ON public.orders (tenant_id, fan_id, created_at DESC);
CREATE INDEX idx_orders_pending_expires ON public.orders (status, expires_at) WHERE status = 'PENDING';
CREATE INDEX idx_tickets_order ON public.tickets (tenant_id, order_id);
CREATE INDEX idx_tickets_fan_status ON public.tickets (tenant_id, fan_id, status);
CREATE INDEX idx_tickets_match_seat ON public.tickets (tenant_id, match_id, seat_id);
CREATE INDEX idx_platform_audit_tenant ON platform.audit_logs (target_tenant_id, created_at DESC);
CREATE INDEX idx_platform_audit_staff ON platform.audit_logs (platform_staff_id, created_at DESC);

-- Mandatory Partial Unique Indexes (Concurrency & Business Rules)
CREATE UNIQUE INDEX uq_active_staff_role
  ON public.staff_roles (tenant_id, staff_id, role_id)
  WHERE assignment_status = 'ACTIVE';

CREATE UNIQUE INDEX uq_venues_one_default
  ON public.venues (tenant_id)
  WHERE is_default = true;

CREATE UNIQUE INDEX uq_match_seat_active
  ON public.tickets (tenant_id, match_id, seat_id)
  WHERE status IN ('HELD', 'VALID', 'CHECKED_IN');

CREATE UNIQUE INDEX uq_matches_active_kickoff
  ON public.matches (tenant_id, kick_off_at)
  WHERE status NOT IN ('CANCELLED', 'POSTPONED');

-- ============================================================================
-- 9. ATTACH updated_at TRIGGERS
-- ============================================================================

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'public.tenants', 'public.profiles', 'public.fans', 'public.staff',
    'public.roles', 'public.staff_roles', 'public.capabilities', 'public.role_capabilities',
    'public.venues', 'public.zones', 'public.seats', 'public.gates',
    'public.matches', 'public.match_zone_prices', 'public.gate_assignments',
    'public.orders', 'public.tickets', 'platform.staff'
  ]
  LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON %s FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t
    );
  END LOOP;
END;
$$;

-- ============================================================================
-- 10. ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ============================================================================

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_zone_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gate_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.audit_logs ENABLE ROW LEVEL SECURITY;

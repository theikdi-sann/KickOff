-- ============================================================================
-- 0015: SEED CAPABILITY CATALOG + BACKFILL EXISTING ROLES
-- ============================================================================
-- `public.capabilities` was never seeded by 0001–0014, so every
-- `get_my_tenant_capabilities()` call returned an empty array and every
-- `has_capability()` RLS check failed. This seeds the 8 codes defined by the
-- `public.capability_code` enum (0002) and grants them to existing CLUB_OWNER
-- roles created before the seed existed.
-- ============================================================================

-- 1. Seed the capability catalog (idempotent).
INSERT INTO public.capabilities (capability_code, capability_name, description, is_active)
VALUES
  ('MANAGE_STAFF',    'Manage staff',      'Invite staff, assign roles and capabilities', true),
  ('MANAGE_VENUES',   'Manage venues',     'Create and edit venues, zones, seats and gates', true),
  ('MANAGE_MATCHES',  'Manage matches',    'Create and edit matches and ticket inventory', true),
  ('MANAGE_GATES',    'Manage gates',      'Configure gates and gate assignments', true),
  ('VIEW_ORDERS',     'View orders',       'View orders and payment statuses', true),
  ('SCAN_TICKETS',    'Scan tickets',      'Validate and check in tickets at gates', true),
  ('OVERRIDE_CHECKIN','Override check-in','Manually override ticket check-in decisions', true),
  ('VIEW_AUDIT_LOGS', 'View audit logs',   'View tenant audit logs', true)
ON CONFLICT (capability_code) DO NOTHING;

-- 2. Backfill existing CLUB_OWNER roles (tenants onboarded before this seed).
INSERT INTO public.role_capabilities (role_id, capability_id)
SELECT r.id, c.id
FROM public.roles r
CROSS JOIN public.capabilities c
WHERE r.role_code = 'CLUB_OWNER'
  AND r.is_active = true
  AND c.is_active = true
ON CONFLICT (role_id, capability_id) DO NOTHING;

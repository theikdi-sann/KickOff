-- 1. Permission enum (auto-generated into database.types.ts)
CREATE TYPE platform.platform_permission AS ENUM (
  'ONBOARD_TENANT',
  'SUSPEND_TENANT',
  'UPDATE_FEE_BPS',
  'MANAGE_PLATFORM_STAFF',
  'VIEW_AUDIT_LOGS'
);

-- 2. Single lookup table mapping each platform_role to its permissions
CREATE TABLE platform.roles (
  role platform.platform_role PRIMARY KEY,
  permissions platform.platform_permission[] NOT NULL DEFAULT '{}',
  description text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Seed the 4 internal roles
INSERT INTO platform.roles (role, permissions, description) VALUES
  (
    'SUPER_ADMIN',
    ARRAY['ONBOARD_TENANT', 'SUSPEND_TENANT', 'UPDATE_FEE_BPS', 'MANAGE_PLATFORM_STAFF', 'VIEW_AUDIT_LOGS']::platform.platform_permission[],
    'Full platform control'
  ),
  (
    'OPERATIONS',
    ARRAY['ONBOARD_TENANT', 'SUSPEND_TENANT', 'VIEW_AUDIT_LOGS']::platform.platform_permission[],
    'Club onboarding and operational management'
  ),
  (
    'FINANCE',
    ARRAY['UPDATE_FEE_BPS', 'VIEW_AUDIT_LOGS']::platform.platform_permission[],
    'Fee configuration and financial oversight'
  ),
  (
    'SUPPORT',
    ARRAY['VIEW_AUDIT_LOGS']::platform.platform_permission[],
    'Read-only support and audit visibility'
  )
ON CONFLICT (role) DO NOTHING;

-- 4. Link platform.staff.role to platform.roles
ALTER TABLE platform.staff
  ADD CONSTRAINT fk_platform_staff_role
  FOREIGN KEY (role) REFERENCES platform.roles(role) ON DELETE RESTRICT;

-- 5. Clean 1-join permission check for Edge Functions / RLS
CREATE OR REPLACE FUNCTION platform.has_permission(
  p_profile_id uuid,
  p_permission platform.platform_permission
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM platform.staff s
    JOIN platform.roles r ON r.role = s.role
    WHERE s.profile_id = p_profile_id
      AND s.status = 'ACTIVE'
      AND p_permission = ANY(r.permissions)
  );
$$;
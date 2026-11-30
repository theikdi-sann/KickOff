-- 1. Create the enum
CREATE TYPE public.capability_code AS ENUM (
  'MANAGE_STAFF',
  'MANAGE_VENUES',
  'MANAGE_MATCHES',
  'MANAGE_GATES',
  'VIEW_ORDERS',
  'SCAN_TICKETS',
  'OVERRIDE_CHECKIN',
  'VIEW_AUDIT_LOGS'
);

-- 2. Convert the column on public.capabilities
ALTER TABLE public.capabilities
  ALTER COLUMN capability_code TYPE public.capability_code
  USING capability_code::public.capability_code;

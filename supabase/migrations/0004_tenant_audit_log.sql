-- ============================================================================
-- 1. ENUM FOR AUDIT OUTCOME
-- ============================================================================

CREATE TYPE public.audit_result AS ENUM ('SUCCESS', 'FAILURE');

-- ============================================================================
-- 2. TENANT AUDIT LOGS TABLE (APPEND-ONLY)
-- ============================================================================

CREATE TABLE public.tenant_audit_logs (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE RESTRICT,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL,

  action text NOT NULL,              -- e.g., 'STAFF_CREATED', 'ROLE_REVOKED', 'PRICE_UPDATED'
  entity_type text,                  -- optional: e.g., 'staff', 'match', 'venue', 'zone'
  entity_id uuid,                    -- optional: ID of the affected record

  result public.audit_result NOT NULL DEFAULT 'SUCCESS',
  result_text text,                  -- optional: success summary or error message
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb, -- before/after values or request context

  created_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, staff_id)
    REFERENCES public.staff(tenant_id, id) ON DELETE RESTRICT
);

-- ============================================================================
-- 3. INDEXES FOR DASHBOARD FILTERING
-- ============================================================================

-- Default timeline view (newest first per club)
CREATE INDEX idx_tenant_audit_logs_created
  ON public.tenant_audit_logs (tenant_id, created_at DESC);

-- Filter by which staff member performed the action
CREATE INDEX idx_tenant_audit_logs_staff
  ON public.tenant_audit_logs (tenant_id, staff_id, created_at DESC);

-- Filter by action type (e.g., all 'PRICE_UPDATED' events)
CREATE INDEX idx_tenant_audit_logs_action
  ON public.tenant_audit_logs (tenant_id, action, created_at DESC);

-- Look up full history of a specific record (e.g., a specific match or staff member)
CREATE INDEX idx_tenant_audit_logs_entity
  ON public.tenant_audit_logs (tenant_id, entity_type, entity_id)
  WHERE entity_id IS NOT NULL;

-- ============================================================================
-- 4. ROW LEVEL SECURITY (READ-ONLY FOR AUTHORIZED STAFF)
-- ============================================================================

ALTER TABLE public.tenant_audit_logs ENABLE ROW LEVEL SECURITY;

-- Only club staff with VIEW_AUDIT_LOGS capability can read their own tenant's logs.
-- No INSERT, UPDATE, or DELETE policies exist, so clients can never tamper with logs.
CREATE POLICY "Authorized staff can view tenant audit logs"
ON public.tenant_audit_logs
FOR SELECT
TO authenticated
USING (public.has_capability(tenant_id, 'VIEW_AUDIT_LOGS'));

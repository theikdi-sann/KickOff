-- ============================================================================
-- 0032: STRIPE CONNECT CAPABILITIES
-- ============================================================================
-- `ALTER TYPE ... ADD VALUE` cannot be used in the same transaction that
-- references the new label, so the two payment capabilities are added in their
-- own migration before 0033 seeds and uses them.
-- ============================================================================

ALTER TYPE public.capability_code ADD VALUE IF NOT EXISTS 'MANAGE_PAYMENTS';
ALTER TYPE public.capability_code ADD VALUE IF NOT EXISTS 'REFUND_ORDERS';

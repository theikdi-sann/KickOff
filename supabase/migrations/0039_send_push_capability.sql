-- ============================================================================
-- 0039: PUSH BROADCAST CAPABILITY
-- ============================================================================
-- `ALTER TYPE ... ADD VALUE` cannot be used in the same transaction that
-- references the new label, so the enum value gets its own migration.
-- ============================================================================

ALTER TYPE public.capability_code ADD VALUE IF NOT EXISTS 'SEND_PUSH';

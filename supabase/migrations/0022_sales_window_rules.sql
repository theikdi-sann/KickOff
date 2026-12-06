-- ============================================================================
-- 0022: SALES WINDOW RULES
-- ============================================================================
-- * sales_open_at must be strictly before sales_close_at
-- * sales_open_at must be before kickoff
-- * sales_close_at must be on or before kickoff
-- All three columns stay nullable (no sales window configured).
-- ============================================================================

ALTER TABLE public.matches
  ADD CONSTRAINT matches_sales_open_before_close
  CHECK (
    sales_open_at IS NULL
    OR sales_close_at IS NULL
    OR sales_open_at < sales_close_at
  );

ALTER TABLE public.matches
  ADD CONSTRAINT matches_sales_open_before_kickoff
  CHECK (
    sales_open_at IS NULL
    OR sales_open_at < kick_off_at
  );

ALTER TABLE public.matches
  ADD CONSTRAINT matches_sales_close_by_kickoff
  CHECK (
    sales_close_at IS NULL
    OR sales_close_at <= kick_off_at
  );

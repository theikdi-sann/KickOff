-- ============================================================================
-- 0034: AUTOMATIC HOLD EXPIRY
-- ============================================================================
-- `expire_stale_orders` already releases expired PENDING holds, but only when a
-- client calls a sales RPC. This adds an all-tenant sweep and schedules it once
-- a minute with pg_cron, so abandoned holds free their seats without traffic.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.expire_all_stale_orders()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid;
  v_tenants int := 0;
BEGIN
  FOR v_tenant IN
    SELECT DISTINCT tenant_id
    FROM public.orders
    WHERE status = 'PENDING'
      AND expires_at <= now()
  LOOP
    PERFORM public.expire_stale_orders(v_tenant, NULL);
    v_tenants := v_tenants + 1;
  END LOOP;

  RETURN v_tenants;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_all_stale_orders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_all_stale_orders() TO service_role;

-- Scheduling is best-effort: a local Postgres without pg_cron still gets the
-- lazy sweep from 0030, and the migration must not fail on a provider that has
-- not enabled the extension.
DO $do$
DECLARE
  v_job bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron'
  ) THEN
    RAISE NOTICE 'pg_cron is not available; hold expiry stays lazy';
    RETURN;
  END IF;

  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron could not be enabled (%); hold expiry stays lazy', SQLERRM;
    RETURN;
  END;

  BEGIN
    SELECT jobid INTO v_job
    FROM cron.job
    WHERE jobname = 'expire-stale-orders';

    IF v_job IS NOT NULL THEN
      PERFORM cron.unschedule(v_job);
    END IF;

    PERFORM cron.schedule(
      'expire-stale-orders',
      '* * * * *',
      'SELECT public.expire_all_stale_orders();'
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron schedule failed (%); hold expiry stays lazy', SQLERRM;
  END;
END;
$do$;

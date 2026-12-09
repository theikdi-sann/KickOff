-- ============================================================================
-- 0038: PUSH MESSAGES, REMINDERS AND DISPATCH
-- ============================================================================
-- Every push is stored before it is sent. The row is both the audit record and
-- the queue entry used by scheduled match reminders. `devices.locale` lets one
-- message fan out as English or Thai per device.
-- ============================================================================

CREATE TYPE public.push_message_status AS ENUM ('QUEUED', 'SENT', 'FAILED');

ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en';

ALTER TABLE public.devices
  DROP CONSTRAINT IF EXISTS devices_locale_check;

ALTER TABLE public.devices
  ADD CONSTRAINT devices_locale_check CHECK (locale IN ('en', 'th'));

CREATE TABLE public.push_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('ORDER_PAID', 'REFUND', 'MATCH_REMINDER', 'BROADCAST')),

  -- Null for broadcasts, which may repeat. Automatic events always set a key
  -- so webhook retries cannot send the same notification twice.
  dedupe_key text,

  audience text NOT NULL DEFAULT 'FAN' CHECK (audience IN ('FAN', 'STAFF', 'ALL')),
  -- When set, only this user's devices receive the push.
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,

  title_en text NOT NULL,
  title_th text NOT NULL,
  body_en text NOT NULL,
  body_th text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,

  status public.push_message_status NOT NULL DEFAULT 'QUEUED',
  sent_count int NOT NULL DEFAULT 0,
  failed_count int NOT NULL DEFAULT 0,
  error text,

  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,

  UNIQUE (tenant_id, dedupe_key)
);

CREATE INDEX push_messages_queue_idx
  ON public.push_messages (status, created_at)
  WHERE status = 'QUEUED';

CREATE INDEX push_messages_tenant_created_idx
  ON public.push_messages (tenant_id, created_at DESC);

ALTER TABLE public.push_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Club staff can view their push history"
ON public.push_messages FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id) OR public.current_user_can_manage_apps());

-- ----------------------------------------------------------------------------
-- MATCH REMINDERS
-- ----------------------------------------------------------------------------
-- Inserts two reminders per fixture: 24 hours and 2 hours before kick-off.
-- Dedupe keys make the function safe to run every few minutes.

CREATE OR REPLACE FUNCTION public.enqueue_match_reminders()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count int := 0;
  v_rows int := 0;
BEGIN
  INSERT INTO public.push_messages (
    tenant_id, kind, dedupe_key, audience,
    title_en, title_th, body_en, body_th, data
  )
  SELECT
    m.tenant_id,
    'MATCH_REMINDER',
    'match:' || m.id || ':24h',
    'FAN',
    'Match tomorrow',
    'นัดแข่งขันพรุ่งนี้',
    'Kick-off is in 24 hours. Your tickets are ready.',
    'อีก 24 ชั่วโมงจะเริ่มเตะ ตั๋วของคุณพร้อมแล้ว',
    jsonb_build_object('type', 'match_reminder', 'matchId', m.id, 'tenantId', m.tenant_id)
  FROM public.matches m
  JOIN public.tenants t ON t.id = m.tenant_id AND t.status = 'ACTIVE'
  WHERE m.status = 'SCHEDULED'
    AND m.kick_off_at > now() + interval '23 hours'
    AND m.kick_off_at <= now() + interval '25 hours'
  ON CONFLICT (tenant_id, dedupe_key) DO NOTHING;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  v_count := v_count + v_rows;

  INSERT INTO public.push_messages (
    tenant_id, kind, dedupe_key, audience,
    title_en, title_th, body_en, body_th, data
  )
  SELECT
    m.tenant_id,
    'MATCH_REMINDER',
    'match:' || m.id || ':2h',
    'FAN',
    'Kick-off soon',
    'ใกล้เวลาเตะแล้ว',
    'Kick-off is in 2 hours. Head to the gate early.',
    'อีก 2 ชั่วโมงจะเริ่มเตะ มาก่อนเวลาเพื่อเข้าประตู',
    jsonb_build_object('type', 'match_reminder', 'matchId', m.id, 'tenantId', m.tenant_id)
  FROM public.matches m
  JOIN public.tenants t ON t.id = m.tenant_id AND t.status = 'ACTIVE'
  WHERE m.status = 'SCHEDULED'
    AND m.kick_off_at > now() + interval '1 hour'
    AND m.kick_off_at <= now() + interval '3 hours'
  ON CONFLICT (tenant_id, dedupe_key) DO NOTHING;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_count + v_rows;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_match_reminders() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_match_reminders() TO service_role;

-- ----------------------------------------------------------------------------
-- DISPATCH TICK
-- ----------------------------------------------------------------------------
-- pg_cron calls this every minute. It POSTs to the push-dispatch function with
-- a secret read from Vault. If the secrets are not configured yet it is a
-- no-op, so the migration is safe to apply before setup is finished.

CREATE OR REPLACE FUNCTION public.dispatch_push_queue()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_url text;
  v_secret text;
BEGIN
  BEGIN
    SELECT decrypted_secret INTO v_url
    FROM vault.decrypted_secrets
    WHERE name = 'push_dispatch_url';

    SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
    WHERE name = 'push_dispatch_secret';
  EXCEPTION WHEN OTHERS THEN
    RETURN 0;
  END;

  IF v_url IS NULL OR v_secret IS NULL THEN
    RETURN 0;
  END IF;

  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-secret', v_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );

  RETURN 1;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_push_queue() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_push_queue() TO service_role;

-- Scheduling is best-effort: local Postgres may not have pg_cron or pg_net.
DO $do$
DECLARE
  v_job bigint;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    BEGIN
      CREATE EXTENSION IF NOT EXISTS pg_cron;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'pg_cron could not be enabled: %', SQLERRM;
    END;

    BEGIN
      SELECT jobid INTO v_job FROM cron.job WHERE jobname = 'enqueue-match-reminders';
      IF v_job IS NOT NULL THEN
        PERFORM cron.unschedule(v_job);
      END IF;

      PERFORM cron.schedule(
        'enqueue-match-reminders',
        '*/10 * * * *',
        'SELECT public.enqueue_match_reminders();'
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'pg_cron reminder schedule failed: %', SQLERRM;
    END;
  ELSE
    RAISE NOTICE 'pg_cron is not available; match reminders stay manual';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN
    BEGIN
      CREATE EXTENSION IF NOT EXISTS pg_net;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'pg_net could not be enabled: %', SQLERRM;
    END;

    BEGIN
      SELECT jobid INTO v_job FROM cron.job WHERE jobname = 'dispatch-push-queue';
      IF v_job IS NOT NULL THEN
        PERFORM cron.unschedule(v_job);
      END IF;

      PERFORM cron.schedule(
        'dispatch-push-queue',
        '* * * * *',
        'SELECT public.dispatch_push_queue();'
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'pg_cron dispatch schedule failed: %', SQLERRM;
    END;
  ELSE
    RAISE NOTICE 'pg_net is not available; push queue needs manual dispatch';
  END IF;
END;
$do$;

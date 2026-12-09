-- ============================================================================
-- 0036: PER-CLUB APP CONFIG, BUILDS AND PUSH DEVICES
-- ============================================================================
-- One codebase produces one Android app per club. `tenant_apps` holds the
-- build-time branding, `app_builds` is the history of EAS builds, and
-- `devices` holds tenant-scoped push tokens so a notification can never leak
-- across clubs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ENUMS
-- ----------------------------------------------------------------------------

CREATE TYPE public.app_build_status AS ENUM (
  'QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELED'
);

-- ----------------------------------------------------------------------------
-- 2. PER-CLUB APP CONFIG
-- ----------------------------------------------------------------------------

CREATE TABLE public.tenant_apps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.tenants(id) ON DELETE CASCADE,

  app_name text NOT NULL,
  -- Android application id. The platform owns this format so two clubs can
  -- never collide in the Play Store or on a phone.
  package_name text NOT NULL UNIQUE
    CHECK (package_name ~ '^app\.kickoff\.[a-z0-9]+$'),
  -- Deep-link scheme, e.g. buriramfc://
  scheme text NOT NULL UNIQUE CHECK (scheme ~ '^[a-z][a-z0-9]*$'),
  version text NOT NULL DEFAULT '0.1.0',

  primary_color text NOT NULL DEFAULT '#111111',
  splash_background text NOT NULL DEFAULT '#111111',
  adaptive_background text NOT NULL DEFAULT '#111111',

  -- Public storage URLs. Null means the build falls back to the KickOff asset.
  icon_url text,
  splash_url text,
  adaptive_icon_url text,
  firebase_config_url text,

  -- EAS build profile name, e.g. club-buriram-fc.
  eas_profile text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT tenant_apps_color_check CHECK (
    primary_color ~ '^#[0-9A-Fa-f]{6}$'
    AND splash_background ~ '^#[0-9A-Fa-f]{6}$'
    AND adaptive_background ~ '^#[0-9A-Fa-f]{6}$'
  )
);

CREATE TRIGGER tenant_apps_set_updated_at
  BEFORE UPDATE ON public.tenant_apps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. BUILD HISTORY
-- ----------------------------------------------------------------------------

CREATE TABLE public.app_builds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  app_id uuid REFERENCES public.tenant_apps(id) ON DELETE SET NULL,

  status public.app_build_status NOT NULL DEFAULT 'QUEUED',
  platform text NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios')),
  eas_build_id text,
  version text,
  apk_url text,
  error_message text,

  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  started_at timestamptz,
  finished_at timestamptz,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX app_builds_tenant_created_idx
  ON public.app_builds (tenant_id, created_at DESC);

CREATE INDEX app_builds_eas_build_idx
  ON public.app_builds (eas_build_id)
  WHERE eas_build_id IS NOT NULL;

CREATE TRIGGER app_builds_set_updated_at
  BEFORE UPDATE ON public.app_builds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. TENANT-SCOPED PUSH DEVICES
-- ----------------------------------------------------------------------------
-- A token belongs to exactly one club. Registration always carries the club
-- id, and push sends filter on it, so Buriram fans never receive Port pushes.

CREATE TABLE public.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,

  expo_push_token text NOT NULL,
  platform text NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios')),
  app_version text,

  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  UNIQUE (tenant_id, expo_push_token)
);

CREATE INDEX devices_tenant_profile_idx ON public.devices (tenant_id, profile_id);

CREATE TRIGGER devices_set_updated_at
  BEFORE UPDATE ON public.devices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. PLATFORM-STAFF HELPER
-- ----------------------------------------------------------------------------
-- Called from RLS. SECURITY DEFINER so authenticated callers do not need
-- USAGE on the platform schema.
CREATE OR REPLACE FUNCTION public.current_user_can_manage_apps()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT platform.has_permission((SELECT auth.uid()), 'ONBOARD_TENANT')
      OR platform.has_permission((SELECT auth.uid()), 'MANAGE_PLATFORM_STAFF');
$$;

REVOKE ALL ON FUNCTION public.current_user_can_manage_apps() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_can_manage_apps() TO authenticated;

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------

ALTER TABLE public.tenant_apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_builds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;

-- Tenant apps: club staff see their app, platform staff manage every app.
CREATE POLICY "Club staff can view their app"
ON public.tenant_apps FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id) OR public.current_user_can_manage_apps());

CREATE POLICY "Platform staff can create apps"
ON public.tenant_apps FOR INSERT TO authenticated
WITH CHECK (public.current_user_can_manage_apps());

CREATE POLICY "Platform staff can update apps"
ON public.tenant_apps FOR UPDATE TO authenticated
USING (public.current_user_can_manage_apps())
WITH CHECK (public.current_user_can_manage_apps());

CREATE POLICY "Platform staff can delete apps"
ON public.tenant_apps FOR DELETE TO authenticated
USING (public.current_user_can_manage_apps());

-- Builds: club staff can watch their own history, platform staff run builds.
CREATE POLICY "Club staff can view their builds"
ON public.app_builds FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id) OR public.current_user_can_manage_apps());

CREATE POLICY "Platform staff can create builds"
ON public.app_builds FOR INSERT TO authenticated
WITH CHECK (public.current_user_can_manage_apps());

CREATE POLICY "Platform staff can update builds"
ON public.app_builds FOR UPDATE TO authenticated
USING (public.current_user_can_manage_apps())
WITH CHECK (public.current_user_can_manage_apps());

CREATE POLICY "Platform staff can delete builds"
ON public.app_builds FOR DELETE TO authenticated
USING (public.current_user_can_manage_apps());

-- Devices: a user owns their tokens; club staff and platform can see them.
CREATE POLICY "Users can view their devices"
ON public.devices FOR SELECT TO authenticated
USING (
  profile_id = (SELECT auth.uid())
  OR public.is_tenant_staff(tenant_id)
  OR public.current_user_can_manage_apps()
);

CREATE POLICY "Users can register their devices"
ON public.devices FOR INSERT TO authenticated
WITH CHECK (profile_id = (SELECT auth.uid()));

CREATE POLICY "Users can update their devices"
ON public.devices FOR UPDATE TO authenticated
USING (profile_id = (SELECT auth.uid()) OR public.current_user_can_manage_apps())
WITH CHECK (profile_id = (SELECT auth.uid()) OR public.current_user_can_manage_apps());

CREATE POLICY "Users can remove their devices"
ON public.devices FOR DELETE TO authenticated
USING (profile_id = (SELECT auth.uid()) OR public.current_user_can_manage_apps());

-- ----------------------------------------------------------------------------
-- 7. STORAGE BUCKETS
-- ----------------------------------------------------------------------------
-- Branding and APKs are public reads because the phone downloads them. Writes
-- are limited to platform staff with the onboarding permission.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'branding', 'branding', true, 5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/json']
  ),
  (
    'apks', 'apks', true, 262144000,
    ARRAY['application/vnd.android.package-archive', 'application/octet-stream']
  )
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Branding assets are public"
ON storage.objects FOR SELECT
USING (bucket_id = 'branding');

CREATE POLICY "Platform staff manage branding"
ON storage.objects FOR ALL TO authenticated
USING (bucket_id = 'branding' AND public.current_user_can_manage_apps())
WITH CHECK (bucket_id = 'branding' AND public.current_user_can_manage_apps());

CREATE POLICY "APK artifacts are public"
ON storage.objects FOR SELECT
USING (bucket_id = 'apks');

CREATE POLICY "Platform staff manage APK artifacts"
ON storage.objects FOR ALL TO authenticated
USING (bucket_id = 'apks' AND public.current_user_can_manage_apps())
WITH CHECK (bucket_id = 'apks' AND public.current_user_can_manage_apps());

-- ----------------------------------------------------------------------------
-- 8. PUBLIC TENANT VIEW: EXPOSE RUNTIME BRANDING
-- ----------------------------------------------------------------------------
-- Columns are appended so the existing view can be replaced in place.

CREATE OR REPLACE VIEW public.public_tenants AS
SELECT
  t.id,
  t.name,
  t.slug,
  t.support_email,
  t.website_url,
  t.currency,
  t.locale,
  t.timezone,
  t.logo_url,
  t.primary_color,
  ta.app_name,
  ta.icon_url AS app_icon_url,
  COALESCE(ta.primary_color, t.primary_color) AS app_primary_color,
  ta.splash_url AS app_splash_url
FROM public.tenants t
LEFT JOIN public.tenant_apps ta
  ON ta.tenant_id = t.id
 AND ta.is_enabled
WHERE t.status = 'ACTIVE';

GRANT SELECT ON public.public_tenants TO anon, authenticated;

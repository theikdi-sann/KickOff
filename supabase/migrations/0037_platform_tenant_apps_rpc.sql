-- ============================================================================
-- 0037: PLATFORM VIEW OF CLUB APPS
-- ============================================================================
-- Platform staff are not tenant staff, so the tenants RLS policy hides clubs
-- from them. This definer RPC exposes only the branding fields the app builder
-- needs, and only to staff with the onboarding permission.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.platform_list_tenant_apps()
RETURNS TABLE (
  tenant_id uuid,
  tenant_name text,
  tenant_slug text,
  tenant_status public.tenant_status,
  app_id uuid,
  app_name text,
  package_name text,
  scheme text,
  version text,
  primary_color text,
  splash_background text,
  adaptive_background text,
  icon_url text,
  splash_url text,
  adaptive_icon_url text,
  firebase_config_url text,
  eas_profile text,
  is_enabled boolean,
  app_updated_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.current_user_can_manage_apps() THEN
    RAISE EXCEPTION 'Forbidden: missing platform app permission'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    t.id,
    t.name,
    t.slug,
    t.status,
    ta.id,
    ta.app_name,
    ta.package_name,
    ta.scheme,
    ta.version,
    ta.primary_color,
    ta.splash_background,
    ta.adaptive_background,
    ta.icon_url,
    ta.splash_url,
    ta.adaptive_icon_url,
    ta.firebase_config_url,
    ta.eas_profile,
    ta.is_enabled,
    ta.updated_at
  FROM public.tenants t
  LEFT JOIN public.tenant_apps ta ON ta.tenant_id = t.id
  WHERE t.status <> 'DEACTIVATED'
  ORDER BY t.name;
END;
$$;

REVOKE ALL ON FUNCTION public.platform_list_tenant_apps() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.platform_list_tenant_apps() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_platform_staff_me(p_profile_id uuid)
RETURNS TABLE (
  staff_id uuid,
  profile_id uuid,
  email text,
  full_name text,
  role platform.platform_role,
  permissions platform.platform_permission[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    s.id AS staff_id,
    s.profile_id,
    p.email,
    p.full_name,
    s.role,
    r.permissions
  FROM platform.staff s
  JOIN platform.roles r ON r.role = s.role
  JOIN public.profiles p ON p.id = s.profile_id
  WHERE s.profile_id = p_profile_id
    AND s.status = 'ACTIVE'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_platform_staff_me(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_platform_staff_me(uuid) TO service_role;
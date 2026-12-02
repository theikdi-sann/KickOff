-- ============================================================================
-- 0013_auth_and_rpcs.sql
-- 1. auth.users -> public.profiles trigger
-- 2. get_my_tenant_capabilities() RPC (for Next.js / Expo apps)
-- 3. onboard_tenant_atomic() & add_club_staff_atomic() RPCs (service_role only)
-- ============================================================================

-- ============================================================================
-- 1. AUTO-CREATE PROFILE ON SIGNUP / INVITE
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    NEW.raw_user_meta_data ->> 'phone'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 2. FETCH CURRENT USER'S CAPABILITIES FOR A CLUB (CLIENT-CALLABLE)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_my_tenant_capabilities(p_tenant_id uuid)
RETURNS public.capability_code[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    ARRAY_AGG(DISTINCT c.capability_code),
    ARRAY[]::public.capability_code[]
  )
  FROM public.staff s
  JOIN public.staff_roles sr
    ON sr.tenant_id = s.tenant_id
   AND sr.staff_id = s.id
   AND sr.assignment_status = 'ACTIVE'
   AND sr.start_date <= now()
   AND (sr.end_date IS NULL OR sr.end_date > now())
  JOIN public.roles r
    ON r.tenant_id = sr.tenant_id
   AND r.id = sr.role_id
   AND r.is_active = true
  JOIN public.role_capabilities rc
    ON rc.role_id = r.id
  JOIN public.capabilities c
    ON c.id = rc.capability_id
   AND c.is_active = true
  WHERE s.tenant_id = p_tenant_id
    AND s.profile_id = (SELECT auth.uid())
    AND s.employment_status = 'ACTIVE';
$$;

REVOKE ALL ON FUNCTION public.get_my_tenant_capabilities(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_tenant_capabilities(uuid) TO authenticated;

-- ============================================================================
-- 3. ATOMIC TENANT ONBOARDING (CALLED BY onboard-tenant EDGE FUNCTION)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.onboard_tenant_atomic(
  p_platform_staff_id uuid,
  p_name text,
  p_slug text,
  p_currency text,
  p_locale text,
  p_timezone text,
  p_owner_profile_id uuid,
  p_owner_full_name text,
  p_owner_phone text,
  p_contact_email text DEFAULT NULL,
  p_application_fee_bps int4 DEFAULT 0
)
RETURNS TABLE (
  tenant_id uuid,
  owner_staff_id uuid,
  owner_role_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant_id uuid;
  v_role_id uuid;
  v_staff_id uuid;
  v_now timestamptz := now();
BEGIN
  -- 1. Create the tenant
  INSERT INTO public.tenants (
    name,
    slug,
    contact_email,
    currency,
    locale,
    timezone,
    application_fee_bps,
    status,
    onboarded_at
  )
  VALUES (
    p_name,
    p_slug,
    p_contact_email,
    p_currency,
    p_locale,
    p_timezone,
    p_application_fee_bps,
    'ACTIVE',
    v_now
  )
  RETURNING id INTO v_tenant_id;

  -- 2. Create the default CLUB_OWNER role
  INSERT INTO public.roles (
    tenant_id,
    role_code,
    role_name,
    is_active
  )
  VALUES (
    v_tenant_id,
    'CLUB_OWNER',
    'Club Owner',
    true
  )
  RETURNING id INTO v_role_id;

  -- 3. Grant all active capabilities to CLUB_OWNER
  INSERT INTO public.role_capabilities (role_id, capability_id)
  SELECT v_role_id, c.id
  FROM public.capabilities c
  WHERE c.is_active = true;

  -- 4. Create the owner's staff record
  INSERT INTO public.staff (
    tenant_id,
    profile_id,
    full_name,
    phone,
    employment_status
  )
  VALUES (
    v_tenant_id,
    p_owner_profile_id,
    p_owner_full_name,
    p_owner_phone,
    'ACTIVE'
  )
  RETURNING id INTO v_staff_id;

  -- 5. Assign CLUB_OWNER role to the owner
  INSERT INTO public.staff_roles (
    tenant_id,
    staff_id,
    role_id,
    start_date,
    assignment_status
  )
  VALUES (
    v_tenant_id,
    v_staff_id,
    v_role_id,
    v_now,
    'ACTIVE'
  );

  -- 6. Record platform audit log
  INSERT INTO platform.audit_logs (
    platform_staff_id,
    target_tenant_id,
    action,
    metadata
  )
  VALUES (
    p_platform_staff_id,
    v_tenant_id,
    'ONBOARD_TENANT',
    jsonb_build_object(
      'slug', p_slug,
      'owner_profile_id', p_owner_profile_id,
      'application_fee_bps', p_application_fee_bps
    )
  );

  RETURN QUERY SELECT v_tenant_id, v_staff_id, v_role_id;
END;
$$;

REVOKE ALL ON FUNCTION public.onboard_tenant_atomic(uuid, text, text, text, text, text, uuid, text, text, text, int4) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.onboard_tenant_atomic(uuid, text, text, text, text, text, uuid, text, text, text, int4) TO service_role;

-- ============================================================================
-- 4. ATOMIC CLUB STAFF CREATION (CALLED BY invite-club-staff EDGE FUNCTION)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.add_club_staff_atomic(
  p_tenant_id uuid,
  p_profile_id uuid,
  p_full_name text,
  p_phone text,
  p_role_ids uuid[],
  p_granted_by_staff_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_staff_id uuid;
  v_role_id uuid;
  v_now timestamptz := now();
BEGIN
  -- 1. Create staff record
  INSERT INTO public.staff (
    tenant_id,
    profile_id,
    full_name,
    phone,
    granted_by,
    employment_status
  )
  VALUES (
    p_tenant_id,
    p_profile_id,
    p_full_name,
    p_phone,
    p_granted_by_staff_id,
    'ACTIVE'
  )
  RETURNING id INTO v_staff_id;

  -- 2. Assign requested roles (composite FK guarantees roles belong to p_tenant_id)
  FOREACH v_role_id IN ARRAY p_role_ids
  LOOP
    INSERT INTO public.staff_roles (
      tenant_id,
      staff_id,
      role_id,
      start_date,
      assignment_status
    )
    VALUES (
      p_tenant_id,
      v_staff_id,
      v_role_id,
      v_now,
      'ACTIVE'
    );
  END LOOP;

  RETURN v_staff_id;
END;
$$;

REVOKE ALL ON FUNCTION public.add_club_staff_atomic(uuid, uuid, text, text, uuid[], uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_club_staff_atomic(uuid, uuid, text, text, uuid[], uuid) TO service_role;
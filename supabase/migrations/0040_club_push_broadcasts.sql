-- ============================================================================
-- 0040: CLUB-OWNED PUSH BROADCASTS
-- ============================================================================
-- Broadcasting is a club capability, not a platform one. Platform staff lose
-- access to device tokens and push history; club owners receive SEND_PUSH and
-- can message their own fans through the club dashboard.
-- ============================================================================

-- 1. Register the capability and let club owners assign it to staff roles.
INSERT INTO public.capabilities (capability_code, capability_name, description, is_active)
VALUES (
  'SEND_PUSH',
  'Send push notifications',
  'Send club broadcasts to fans and staff',
  true
)
ON CONFLICT (capability_code) DO NOTHING;

INSERT INTO public.role_capabilities (role_id, capability_id)
SELECT r.id, c.id
FROM public.roles r
CROSS JOIN public.capabilities c
WHERE r.role_code = 'CLUB_OWNER'
  AND r.is_active = true
  AND c.capability_code = 'SEND_PUSH'
  AND c.is_active = true
ON CONFLICT (role_id, capability_id) DO NOTHING;

-- 2. Push history belongs to the club, not the platform.
DROP POLICY IF EXISTS "Club staff can view their push history" ON public.push_messages;

CREATE POLICY "Club staff with SEND_PUSH can view their push history"
ON public.push_messages FOR SELECT TO authenticated
USING (
  public.is_tenant_staff(tenant_id)
  AND public.has_capability(tenant_id, 'SEND_PUSH')
);

-- 3. Remove platform access to device tokens. Owners with SEND_PUSH can see
--    their club's devices; users still manage their own token.
DROP POLICY IF EXISTS "Users can view their devices" ON public.devices;
DROP POLICY IF EXISTS "Users can update their devices" ON public.devices;
DROP POLICY IF EXISTS "Users can remove their devices" ON public.devices;
DROP POLICY IF EXISTS "Users can register their devices" ON public.devices;

CREATE POLICY "Users can view their own devices"
ON public.devices FOR SELECT TO authenticated
USING (
  profile_id = (SELECT auth.uid())
  OR (
    public.is_tenant_staff(tenant_id)
    AND public.has_capability(tenant_id, 'SEND_PUSH')
  )
);

CREATE POLICY "Users can register their own devices"
ON public.devices FOR INSERT TO authenticated
WITH CHECK (profile_id = (SELECT auth.uid()));

CREATE POLICY "Users can update their own devices"
ON public.devices FOR UPDATE TO authenticated
USING (profile_id = (SELECT auth.uid()))
WITH CHECK (profile_id = (SELECT auth.uid()));

CREATE POLICY "Users can remove their own devices"
ON public.devices FOR DELETE TO authenticated
USING (profile_id = (SELECT auth.uid()));

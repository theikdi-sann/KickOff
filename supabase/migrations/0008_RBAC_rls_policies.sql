ALTER TABLE public.capabilities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Active staff can view active capabilities"
ON public.capabilities FOR SELECT TO authenticated
USING (
  is_active = true
  AND EXISTS (
    SELECT 1 FROM public.staff s
    WHERE s.profile_id = auth.uid()
      AND s.employment_status = 'ACTIVE'
  )
);



ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can view club roles"
ON public.roles FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id));

CREATE POLICY "Staff managers can manage club roles"
ON public.roles FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_STAFF'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_STAFF'));



ALTER TABLE public.role_capabilities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tenant staff can view role capabilities"
ON public.role_capabilities FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.roles r
    WHERE r.id = role_capabilities.role_id
      AND public.is_tenant_staff(r.tenant_id)
  )
);

-- A logged-in user can view, add, edit, or delete role-capability links only if that role belongs to a club where the user has the MANAGE_STAFF capability.

CREATE POLICY "Staff managers can manage role capabilities"
ON public.role_capabilities FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.roles r
    WHERE r.id = role_capabilities.role_id
      AND public.has_capability(r.tenant_id, 'MANAGE_STAFF')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.roles r
    WHERE r.id = role_capabilities.role_id
      AND public.has_capability(r.tenant_id, 'MANAGE_STAFF')
  )
);



ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;

-- Required so the Post-Login Guard can verify a user's own club memberships
CREATE POLICY "Users can view their own staff memberships"
ON public.staff FOR SELECT TO authenticated
USING (profile_id = auth.uid());

CREATE POLICY "Tenant staff can view club colleagues"
ON public.staff FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id));

-- Staff creation goes through `invite-club-staff` Edge Function (service_role);
-- updates (e.g., status/contact info) are allowed for MANAGE_STAFF.
CREATE POLICY "Staff managers can update club staff"
ON public.staff FOR UPDATE TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_STAFF'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_STAFF'));


ALTER TABLE public.staff_roles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own role assignments"
ON public.staff_roles FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.staff s
    WHERE s.tenant_id = staff_roles.tenant_id
      AND s.id = staff_roles.staff_id
      AND s.profile_id = auth.uid()
  )
);

CREATE POLICY "Tenant staff can view club role assignments"
ON public.staff_roles FOR SELECT TO authenticated
USING (public.is_tenant_staff(tenant_id));

CREATE POLICY "Staff managers can manage role assignments"
ON public.staff_roles FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_STAFF'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_STAFF'));
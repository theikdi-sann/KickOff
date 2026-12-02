ALTER TABLE public.fans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Fans can view their own fan records"
ON public.fans FOR SELECT TO authenticated
USING (profile_id = auth.uid());

CREATE POLICY "Authorized staff can view club fans"
ON public.fans FOR SELECT TO authenticated
USING (
  public.has_capability(tenant_id, 'VIEW_ORDERS')
  OR public.has_capability(tenant_id, 'MANAGE_STAFF')
);
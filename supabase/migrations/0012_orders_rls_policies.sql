ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Fans can view their own orders"
ON public.orders FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.fans f
    WHERE f.tenant_id = orders.tenant_id
      AND f.id = orders.fan_id
      AND f.profile_id = auth.uid()
  )
);

CREATE POLICY "Authorized staff can view club orders"
ON public.orders FOR SELECT TO authenticated
USING (public.has_capability(tenant_id, 'VIEW_ORDERS'));

ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view venues"
ON public.venues FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY "Venue managers can manage venues"
ON public.venues FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_VENUES'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_VENUES'));

ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view matches"
ON public.matches FOR SELECT TO anon, authenticated
USING (true);

CREATE POLICY "Match managers can manage matches"
ON public.matches FOR ALL TO authenticated
USING (public.has_capability(tenant_id, 'MANAGE_MATCHES'))
WITH CHECK (public.has_capability(tenant_id, 'MANAGE_MATCHES'));
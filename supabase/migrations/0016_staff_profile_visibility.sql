-- Staff managers need colleague profile emails to render the staff table.
-- Existing policy only allows `id = auth.uid()` (own profile).
CREATE POLICY "Staff managers can view colleague profiles"
ON public.profiles FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.staff s
    WHERE s.profile_id = profiles.id
      AND s.employment_status = 'ACTIVE'
      AND public.has_capability(s.tenant_id, 'MANAGE_STAFF')
  )
);
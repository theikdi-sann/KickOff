-- ============================================================================
-- 0043: FANS CAN READ THE ZONE + GATES ON THEIR OWN TICKETS
-- ============================================================================
-- The matchday pass now shows the seat's zone and the gate(s) serving that
-- zone, so the fan knows where to enter and the scanner can compare the pass
-- with the gate it is scanning at.
--
-- Zones and gates were staff-only (0017). A fan may read only the zone of a
-- seat on their own active ticket, and only the gates attached to that zone.
-- ============================================================================

CREATE POLICY "Fans can view zones on their tickets"
ON public.zones FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.tickets t
    JOIN public.seats s
      ON s.tenant_id = t.tenant_id
     AND s.id = t.seat_id
    WHERE s.zone_id = zones.id
      AND public.fan_owns_active(t.tenant_id, t.fan_id)
  )
);

CREATE POLICY "Fans can view gates on their tickets"
ON public.gates FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.tickets t
    JOIN public.seats s
      ON s.tenant_id = t.tenant_id
     AND s.id = t.seat_id
    WHERE s.zone_id = gates.zone_id
      AND public.fan_owns_active(t.tenant_id, t.fan_id)
  )
);

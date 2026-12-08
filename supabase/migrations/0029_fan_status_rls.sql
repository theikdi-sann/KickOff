-- ============================================================================
-- 0029: ENFORCE ACTIVE FAN STATUS IN FAN-FACING RLS
-- ============================================================================
-- Fan access is ownership-based. The only fan-level
-- state that changes what a supporter may read is their own `fans` row:
--   * status = ACTIVE, and
--   * suspended_until is null or already passed.
-- These policies previously checked ownership only, so a SUSPENDED or
-- DEACTIVATED supporter could still read their orders and tickets. Staff
-- policies are unchanged; a suspended fan's own `fans` row stays readable so
-- the app can explain the suspension.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Is this fan row owned by the caller AND currently active?
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fan_owns_active(
  p_tenant_id uuid,
  p_fan_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.fans f
    WHERE f.tenant_id = p_tenant_id
      AND f.id = p_fan_id
      AND f.profile_id = auth.uid()
      AND f.status = 'ACTIVE'
      AND (f.suspended_until IS NULL OR f.suspended_until <= now())
  );
$$;

REVOKE ALL ON FUNCTION public.fan_owns_active(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.fan_owns_active(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Orders: own + active fan
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Fans can view their own orders" ON public.orders;

CREATE POLICY "Fans can view their own orders"
ON public.orders FOR SELECT TO authenticated
USING (public.fan_owns_active(tenant_id, fan_id));

-- ---------------------------------------------------------------------------
-- Tickets: own + active fan
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Fans can view their own tickets" ON public.tickets;

CREATE POLICY "Fans can view their own tickets"
ON public.tickets FOR SELECT TO authenticated
USING (public.fan_owns_active(tenant_id, fan_id));

-- ---------------------------------------------------------------------------
-- Seats: seats attached to the caller's active tickets
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Fans can view seats on their tickets" ON public.seats;

CREATE POLICY "Fans can view seats on their tickets"
ON public.seats FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.tickets t
    WHERE t.tenant_id = seats.tenant_id
      AND t.seat_id = seats.id
      AND public.fan_owns_active(t.tenant_id, t.fan_id)
  )
);

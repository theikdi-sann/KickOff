-- ============================================================================
-- 0031: PAYMENTS — PAYMENT INTENT PREPARATION + ATTACHMENT
-- ============================================================================
-- Phase 2 creates a Stripe PaymentIntent for a PENDING order hold, then the
-- Stripe webhook settles it through `public.confirm_order_paid` (0030).
--
--   * fan_order_for_payment(order)        — authenticated; caller-owned order
--                                           snapshot (status reflects EXPIRED)
--   * attach_payment_intent(order, pi)    — service_role; idempotent PI binding
--
-- `orders`/`tickets` remain SELECT-only under RLS, so the payment edge
-- functions use these narrow SECURITY DEFINER RPCs instead of broad access.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Read the caller's payable order
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fan_order_for_payment(p_order_id uuid)
RETURNS TABLE (
  tenant_id uuid,
  order_id uuid,
  order_number text,
  fan_id uuid,
  status public.order_status,
  currency text,
  subtotal numeric,
  total numeric,
  expires_at timestamptz,
  stripe_payment_intent_id text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: sign-in required'
      USING ERRCODE = '42501';
  END IF;

  SELECT o.*
    INTO v_order
  FROM public.orders o
  JOIN public.fans f
    ON f.tenant_id = o.tenant_id
   AND f.id = o.fan_id
  JOIN public.tenants t
    ON t.id = o.tenant_id
   AND t.status = 'ACTIVE'
  WHERE o.id = p_order_id
    AND f.profile_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found'
      USING ERRCODE = 'P0002';
  END IF;

  -- Lazily settle a lapsed hold so the caller sees EXPIRED, never a stale
  -- PENDING. Nothing may raise after this: a RAISE would roll the sweep back.
  IF v_order.status = 'PENDING' AND v_order.expires_at <= now() THEN
    PERFORM public.expire_stale_orders(v_order.tenant_id, NULL);

    SELECT o.*
      INTO v_order
    FROM public.orders o
    WHERE o.tenant_id = v_order.tenant_id
      AND o.id = p_order_id;
  END IF;

  RETURN QUERY
  SELECT
    v_order.tenant_id,
    v_order.id,
    v_order.order_number,
    v_order.fan_id,
    v_order.status,
    v_order.currency,
    v_order.subtotal,
    v_order.total,
    v_order.expires_at,
    v_order.stripe_payment_intent_id;
END;
$$;

REVOKE ALL ON FUNCTION public.fan_order_for_payment(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fan_order_for_payment(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Bind a PaymentIntent to the order (service_role only, idempotent)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.attach_payment_intent(
  p_order_id uuid,
  p_payment_intent_id text
)
RETURNS TABLE (
  order_id uuid,
  stripe_payment_intent_id text,
  order_status public.order_status
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF p_payment_intent_id IS NULL OR length(btrim(p_payment_intent_id)) = 0 THEN
    RAISE EXCEPTION 'Payment intent id is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT o.*
    INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_order.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Order is not awaiting payment'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_order.expires_at <= now() THEN
    RAISE EXCEPTION 'Order has expired'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_order.stripe_payment_intent_id IS NOT NULL
     AND v_order.stripe_payment_intent_id <> p_payment_intent_id THEN
    RAISE EXCEPTION 'Order already has a different payment intent'
      USING ERRCODE = 'P0001';
  END IF;

  IF v_order.stripe_payment_intent_id IS NULL THEN
    UPDATE public.orders AS o
       SET stripe_payment_intent_id = p_payment_intent_id
     WHERE o.tenant_id = v_order.tenant_id
       AND o.id = v_order.id;
  END IF;

  RETURN QUERY
  SELECT
    v_order.id,
    coalesce(v_order.stripe_payment_intent_id, p_payment_intent_id),
    v_order.status;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Payment intent is already attached to another order'
      USING ERRCODE = '23505';
END;
$$;

REVOKE ALL ON FUNCTION public.attach_payment_intent(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.attach_payment_intent(uuid, text) TO service_role;

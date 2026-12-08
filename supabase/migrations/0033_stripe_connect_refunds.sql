-- ============================================================================
-- 0033: STRIPE CONNECT ACCOUNT STATE + ORDER REFUNDS
-- ============================================================================
-- Each club pays through its own Stripe connected account. Only the account id
-- and readiness flags live in the database; secret keys stay in Edge Function
-- secrets. Refunds are recorded for audit and settle the order idempotently.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tenant payment readiness
-- ---------------------------------------------------------------------------
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS stripe_account_type text,
  ADD COLUMN IF NOT EXISTS stripe_charges_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_payouts_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_details_submitted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS stripe_onboarded_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Refund records
-- ---------------------------------------------------------------------------
CREATE TYPE public.refund_status AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELED');

CREATE TABLE public.order_refunds (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  stripe_refund_id text NOT NULL,
  stripe_payment_intent_id text NOT NULL,
  amount numeric(10, 2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  status public.refund_status NOT NULL DEFAULT 'PENDING',
  reason text,
  requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (tenant_id, id),
  UNIQUE (stripe_refund_id),
  FOREIGN KEY (tenant_id, order_id)
    REFERENCES public.orders(tenant_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_order_refunds_order
  ON public.order_refunds (tenant_id, order_id, created_at DESC);

CREATE TRIGGER trg_set_updated_at
  BEFORE UPDATE ON public.order_refunds
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.order_refunds ENABLE ROW LEVEL SECURITY;

-- Staff who can see orders can see the refunds attached to them. No write
-- policy exists: only the service role (Edge Functions) records refunds.
CREATE POLICY "Order staff can view order refunds"
ON public.order_refunds FOR SELECT TO authenticated
USING (public.has_capability(tenant_id, 'VIEW_ORDERS'));

REVOKE ALL ON public.order_refunds FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.order_refunds TO authenticated;

-- ---------------------------------------------------------------------------
-- 3. Payment capabilities
-- ---------------------------------------------------------------------------
INSERT INTO public.capabilities (capability_code, capability_name, description, is_active)
VALUES
  ('MANAGE_PAYMENTS', 'Manage payments', 'Connect Stripe and manage club payment settings', true),
  ('REFUND_ORDERS',   'Refund orders',   'Issue refunds for paid ticket orders', true)
ON CONFLICT (capability_code) DO NOTHING;

-- Existing club owners get the two new capabilities.
INSERT INTO public.role_capabilities (role_id, capability_id)
SELECT r.id, c.id
FROM public.roles r
CROSS JOIN public.capabilities c
WHERE r.role_code = 'CLUB_OWNER'
  AND r.is_active = true
  AND c.capability_code IN ('MANAGE_PAYMENTS', 'REFUND_ORDERS')
  AND c.is_active = true
ON CONFLICT (role_id, capability_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. Idempotent refund settlement RPC (service role only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_order_refund(
  p_tenant_id uuid,
  p_order_id uuid,
  p_stripe_refund_id text,
  p_payment_intent_id text,
  p_amount numeric,
  p_currency text,
  p_status public.refund_status,
  p_reason text DEFAULT NULL
)
RETURNS TABLE (
  order_status public.order_status,
  refunded_total numeric,
  ticket_count int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_refunded numeric(12, 2) := 0;
  v_status public.order_status;
  v_ticket_count int := 0;
BEGIN
  SELECT *
  INTO v_order
  FROM public.orders
  WHERE tenant_id = p_tenant_id
    AND id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for this tenant'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_order.stripe_payment_intent_id IS DISTINCT FROM p_payment_intent_id THEN
    RAISE EXCEPTION 'Refund does not match the order payment intent'
      USING ERRCODE = '22000';
  END IF;

  INSERT INTO public.order_refunds (
    tenant_id, order_id, stripe_refund_id, stripe_payment_intent_id,
    amount, currency, status, reason
  )
  VALUES (
    p_tenant_id, p_order_id, p_stripe_refund_id, p_payment_intent_id,
    p_amount, p_currency, p_status, p_reason
  )
  ON CONFLICT (stripe_refund_id) DO UPDATE
    SET status = EXCLUDED.status,
        reason = COALESCE(EXCLUDED.reason, public.order_refunds.reason),
        updated_at = now();

  -- A failed/canceled refund never changes the order.
  IF p_status <> 'SUCCEEDED' THEN
    RETURN QUERY SELECT v_order.status, 0::numeric, 0;
    RETURN;
  END IF;

  SELECT COALESCE(SUM(r.amount), 0)
  INTO v_refunded
  FROM public.order_refunds r
  WHERE r.tenant_id = p_tenant_id
    AND r.order_id = p_order_id
    AND r.status = 'SUCCEEDED';

  IF v_refunded >= v_order.total THEN
    v_status := 'REFUNDED';

    UPDATE public.tickets
    SET status = 'REFUNDED'
    WHERE tenant_id = p_tenant_id
      AND order_id = p_order_id
      AND status IN ('HELD', 'VALID', 'CHECKED_IN');
    GET DIAGNOSTICS v_ticket_count = ROW_COUNT;
  ELSIF v_refunded > 0 THEN
    v_status := 'PARTIALLY_REFUNDED';
  ELSE
    v_status := v_order.status;
  END IF;

  IF v_order.status IN ('PAID', 'PARTIALLY_REFUNDED', 'REFUNDED') THEN
    UPDATE public.orders
    SET status = v_status
    WHERE tenant_id = p_tenant_id
      AND id = p_order_id;
  END IF;

  RETURN QUERY SELECT v_status, v_refunded, v_ticket_count;
END;
$$;

REVOKE ALL ON FUNCTION public.record_order_refund(
  uuid, uuid, text, text, numeric, text, public.refund_status, text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_order_refund(
  uuid, uuid, text, text, numeric, text, public.refund_status, text
) TO service_role;

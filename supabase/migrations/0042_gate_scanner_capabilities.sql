-- ============================================================================
-- 0042: GATE SCANNERS CANNOT SEE ORDERS
-- ============================================================================
-- The demo seed originally granted VIEW_ORDERS to the GATE_SCANNER role, which
-- exposed the Orders page and order/revenue widgets on the club Overview.
-- A gate scanner only needs SCAN_TICKETS. This removes VIEW_ORDERS from every
-- existing GATE_SCANNER role, including tenants seeded before this migration.
--
-- Custom roles are untouched; only the built-in role code is corrected.
-- ============================================================================

DELETE FROM public.role_capabilities rc
USING public.roles r, public.capabilities c
WHERE rc.role_id = r.id
  AND rc.capability_id = c.id
  AND r.role_code = 'GATE_SCANNER'
  AND c.capability_code = 'VIEW_ORDERS';

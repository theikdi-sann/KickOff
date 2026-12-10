import type { Database } from '@kickoff/shared';

type CapabilityCode = Database['public']['Enums']['capability_code'];

/**
 * Capabilities that grant access to the club Overview. Gate-only staff
 * (SCAN_TICKETS / OVERRIDE_CHECKIN) are deliberately excluded because the
 * Overview exposes revenue, orders and staffing.
 */
export const OVERVIEW_CAPABILITIES: readonly CapabilityCode[] = [
  'MANAGE_STAFF',
  'MANAGE_VENUES',
  'MANAGE_GATES',
  'MANAGE_MATCHES',
  'VIEW_ORDERS',
  'MANAGE_PAYMENTS',
  'REFUND_ORDERS',
  'SEND_PUSH',
  'VIEW_AUDIT_LOGS',
];

export function canViewClubOverview(
  capabilities: readonly CapabilityCode[] | null | undefined,
): boolean {
  if (!capabilities) return false;
  return capabilities.some((code) => OVERVIEW_CAPABILITIES.includes(code));
}

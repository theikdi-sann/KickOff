/**
 * The staff-role claim vocabulary — the words the JWT claim and the UI agree
 * on.
 *
 * ⚠️ REBOOT NOTE: this file still encodes the *old* RBAC projection
 * (`auth.users.app_metadata.role` + `capabilities`). The new design in
 * `supabase/migrations/0001_init.sql` models authorisation with the
 * `roles` / `staff_roles` / `capabilities` / `role_capabilities` tables
 * instead. The kept admin shell reads these predicates today; they must be
 * replaced by a claim derived from `staff_roles` + `role_capabilities`
 * before RBAC is considered working again.
 *
 * The vocabulary is exactly two staff roles: `admin` keeps every privilege,
 * `gatekeeper` may scan passes and undo their own scans.
 */

import { z } from 'zod';

/** The role vocabulary shared by the JWT claim and the UI. */
export const STAFF_ROLES = ['customer', 'admin', 'gatekeeper'] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

/** The role of a signed-in user, read from the JWT claim. */
export const staffRoleSchema = z.enum(STAFF_ROLES);

/** True for the role that keeps every privilege. */
export function isAdminRole(value: unknown): boolean {
  return value === 'admin';
}

/** True for a role that may work the gate (admin or gatekeeper). */
export function isStaffRole(value: unknown): boolean {
  return value === 'admin' || value === 'gatekeeper';
}

/** Narrows an unknown value to the staff role vocabulary. */
export function staffRoleOf(value: unknown): StaffRole | null {
  const parsed = staffRoleSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The closed capability catalogue (legacy claim shape — see REBOOT NOTE). */
export const STAFF_CAPABILITIES = [
  'manage_staff',
  'operate_gate',
  'manage_matches',
  'manage_venues',
  'publish_news',
  'refund_orders',
  'read_audit',
  'manage_settings',
  'export_data',
  'view_reports',
] as const;

export type Capability = (typeof STAFF_CAPABILITIES)[number];

/**
 * The capabilities a signed-in user carries.
 *
 * Built-in `admin` always has all ten and `gatekeeper` has `operate_gate`,
 * even for tokens issued before custom roles existed. A custom role reads the
 * `capabilities` claim assigned with it.
 */
export function capabilitiesOf(
  metadata: Record<string, unknown> | undefined,
): Capability[] {
  const role = metadata?.role;
  if (role === 'admin') return [...STAFF_CAPABILITIES];
  if (role === 'gatekeeper') return ['operate_gate'];
  const held = metadata?.capabilities;
  if (!Array.isArray(held)) return [];
  return STAFF_CAPABILITIES.filter((capability) => held.includes(capability));
}

/** True when the claim carries one capability. */
export function hasCapability(
  metadata: Record<string, unknown> | undefined,
  capability: Capability,
): boolean {
  return capabilitiesOf(metadata).includes(capability);
}

/** True for any staff member (at least one capability). */
export function isConsoleStaff(metadata: Record<string, unknown> | undefined): boolean {
  return capabilitiesOf(metadata).length > 0;
}

/** True for an admin-equivalent claim (all ten capabilities). */
export function isFullAdmin(metadata: Record<string, unknown> | undefined): boolean {
  return capabilitiesOf(metadata).length === STAFF_CAPABILITIES.length;
}

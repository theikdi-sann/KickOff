import type { Database } from '@kickoff/shared';

export type PlatformRole = Database['platform']['Enums']['platform_role'];
export type PlatformPermission = Database['platform']['Enums']['platform_permission'];
export type Capability = Database['public']['Enums']['capability_code'];

export function hasPlatformPermission(
  held: readonly string[] | undefined,
  permission: PlatformPermission,
): boolean {
  return Array.isArray(held) && held.includes(permission);
}

export function hasCapability(
  held: readonly string[] | undefined,
  capability: Capability,
): boolean {
  return Array.isArray(held) && held.includes(capability);
}

export function hasAnyCapability(
  held: readonly string[] | undefined,
  required: readonly Capability[],
): boolean {
  return Array.isArray(held) && required.some((cap) => held.includes(cap));
}

export function hasAllCapabilities(
  held: readonly string[] | undefined,
  required: readonly Capability[],
): boolean {
  return Array.isArray(held) && required.every((cap) => held.includes(cap));
}
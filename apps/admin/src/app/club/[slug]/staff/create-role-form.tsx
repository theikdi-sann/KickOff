'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreateClubRoleInputSchema } from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

export type CapabilityOption = {
  id: string;
  code: string;
};

/**
 * Derives a stable, tenant-unique role code from the display name.
 * Custom roles are prefixed so they can never collide with system roles
 * such as CLUB_OWNER.
 */
function buildRoleCode(roleName: string): string {
  const slug = roleName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  return slug ? `CUSTOM_${slug}` : '';
}

export function CreateRoleForm({
  tenantId,
  capabilities,
}: {
  tenantId: string;
  capabilities: CapabilityOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function toggleCapability(code: string) {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSuccessMsg(null);

    const parsed = CreateClubRoleInputSchema.safeParse({
      tenantId,
      name,
      capabilityCodes: selectedCodes,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    const { name: roleName, capabilityCodes } = parsed.data;

    const roleCode = buildRoleCode(roleName);
    if (!roleCode) {
      setFieldErrors({ name: ['Role name must contain letters or numbers.'] });
      return;
    }

    const capabilityIdByCode = new Map(
      capabilities.map((capability) => [capability.code, capability.id]),
    );

    const capabilityIds = capabilityCodes
      .map((code) => capabilityIdByCode.get(code))
      .filter((id): id is string => Boolean(id));

    if (capabilityIds.length !== capabilityCodes.length) {
      setError('One or more selected capabilities are no longer available.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      const { data: role, error: roleError } = await supabase
        .from('roles')
        .insert({
          tenant_id: tenantId,
          role_code: roleCode,
          role_name: roleName,
          is_active: true,
        })
        .select('id, role_name')
        .single();

      if (roleError || !role) {
        setError(
          roleError?.code === '23505'
            ? `A role named "${roleName}" already exists for this club.`
            : roleError?.message ?? 'Failed to create role.',
        );
        return;
      }

      const { error: grantError } = await supabase.from('role_capabilities').insert(
        capabilityIds.map((capabilityId) => ({
          role_id: role.id,
          capability_id: capabilityId,
        })),
      );

      if (grantError) {
        // Roll back the role so we never leave a role without its capabilities.
        await supabase.from('roles').delete().eq('id', role.id);
        setError(grantError.message);
        return;
      }

      setSuccessMsg(
        `Created role "${role.role_name}" with ${capabilityCodes.length} capabilities.`,
      );
      setName('');
      setSelectedCodes([]);
      router.refresh();
    } catch {
      setError('Unexpected error while creating role.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded border p-4">
      <h2 className="text-lg font-medium">Create Custom Role</h2>

      <div className="max-w-sm">
        <label className="mb-1 block text-sm font-medium">Role Name</label>
        <input
          type="text"
          required
          placeholder="e.g. Gatekeeper"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded border px-3 py-2"
        />
        {fieldErrors.name && (
          <p className="mt-1 text-xs text-red-600">{fieldErrors.name[0]}</p>
        )}
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium">Capabilities</label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4">
          {capabilities.map((capability) => (
            <label
              key={capability.id}
              className="flex cursor-pointer items-center gap-2 rounded border px-3 py-2 font-mono text-xs"
            >
              <input
                type="checkbox"
                checked={selectedCodes.includes(capability.code)}
                onChange={() => toggleCapability(capability.code)}
              />
              <span>{capability.code}</span>
            </label>
          ))}
        </div>
        {fieldErrors.capabilityCodes && (
          <p className="mt-1 text-xs text-red-600">{fieldErrors.capabilityCodes[0]}</p>
        )}
      </div>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {successMsg && (
        <p className="rounded bg-green-50 p-3 text-sm text-green-800">{successMsg}</p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="rounded bg-black px-5 py-2 text-sm text-white disabled:opacity-50"
      >
        {loading ? 'Creating...' : 'Create Role'}
      </button>
    </form>
  );
}

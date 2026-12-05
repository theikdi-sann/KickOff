import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { CreateRoleForm } from './create-role-form';
import { InviteStaffForm } from './invite-staff-form';

export default async function ClubStaffPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createClient();

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('slug', slug)
    .maybeSingle();

  if (!tenant) {
    notFound();
  }

  // Enforce MANAGE_STAFF capability
  const { data: capabilities } = await supabase.rpc('get_my_tenant_capabilities', {
    p_tenant_id: tenant.id,
  });

  if (!Array.isArray(capabilities) || !capabilities.includes('MANAGE_STAFF')) {
    redirect(`/club/${slug}`);
  }

  // Load roles, the capability catalogue, role grants and current staff in parallel
  const [
    { data: roles },
    { data: capabilityCatalog },
    { data: roleCapabilities },
    { data: staffMembers },
  ] = await Promise.all([
    supabase
      .from('roles')
      .select('id, role_code, role_name, is_active')
      .eq('tenant_id', tenant.id)
      .order('role_name'),
    supabase
      .from('capabilities')
      .select('id, capability_code')
      .eq('is_active', true)
      .order('capability_code'),
    supabase.from('role_capabilities').select('role_id, capability_id'),
    supabase
      .from('staff')
      .select(
        `
        id,
        full_name,
        phone,
        employment_status,
        profile:profiles(email),
        staff_roles(role:roles(id, role_code, role_name))
      `,
      )
      .eq('tenant_id', tenant.id)
      .order('full_name'),
  ]);

  const capabilityOptions = (capabilityCatalog ?? []).map((capability) => ({
    id: capability.id,
    code: capability.capability_code,
  }));

  const capabilityCodeById = new Map(
    capabilityOptions.map((capability) => [capability.id, capability.code]),
  );

  const capabilityCodesByRoleId = new Map<string, string[]>();
  for (const grant of roleCapabilities ?? []) {
    const code = capabilityCodeById.get(grant.capability_id);
    if (!code) continue;

    const codes = capabilityCodesByRoleId.get(grant.role_id) ?? [];
    codes.push(code);
    capabilityCodesByRoleId.set(grant.role_id, codes);
  }

  const roleOptions = (roles ?? []).map((role) => ({
    id: role.id,
    name: role.role_name ?? role.role_code,
  }));

  return (
    <main className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Staff &amp; Roles</h1>
        <p className="text-sm text-neutral-600">
          Manage custom roles, capabilities and staff assignments for {tenant.name}.
        </p>
      </div>

      <CreateRoleForm tenantId={tenant.id} capabilities={capabilityOptions} />

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Club Roles ({roles?.length ?? 0})</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(roles ?? []).map((role) => {
            const codes = capabilityCodesByRoleId.get(role.id) ?? [];

            return (
              <div key={role.id} className="rounded border p-3">
                <div className="mb-2 flex items-center gap-2">
                  <span className="font-medium">{role.role_name ?? role.role_code}</span>
                  <span className="font-mono text-xs text-neutral-500">{role.role_code}</span>
                  {!role.is_active && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                      Inactive
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {codes.length > 0 ? (
                    codes.map((code) => (
                      <span
                        key={code}
                        className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-xs"
                      >
                        {code}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-neutral-500">No capabilities</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <InviteStaffForm tenantId={tenant.id} roles={roleOptions} />

      <section className="space-y-3">
        <h2 className="text-lg font-medium">Current Staff ({staffMembers?.length ?? 0})</h2>
        <div className="overflow-x-auto rounded border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-neutral-50">
              <tr>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">Phone</th>
                <th className="px-4 py-2 font-medium">Roles</th>
                <th className="px-4 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(staffMembers ?? []).map((member) => {
                const email = Array.isArray(member.profile)
                  ? member.profile[0]?.email
                  : member.profile?.email;

                const assignedRoles = (member.staff_roles ?? [])
                  .map((staffRole) => {
                    const role = Array.isArray(staffRole.role)
                      ? staffRole.role[0]
                      : staffRole.role;
                    return role ? role.role_name ?? role.role_code : null;
                  })
                  .filter((name): name is string => Boolean(name));

                return (
                  <tr key={member.id}>
                    <td className="px-4 py-2 font-medium">{member.full_name}</td>
                    <td className="px-4 py-2 text-neutral-600">{email ?? '—'}</td>
                    <td className="px-4 py-2 text-neutral-600">{member.phone ?? '—'}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1">
                        {assignedRoles.map((roleName) => (
                          <span
                            key={roleName}
                            className="rounded bg-neutral-100 px-2 py-0.5 text-xs"
                          >
                            {roleName}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs">{member.employment_status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

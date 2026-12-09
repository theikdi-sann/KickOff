'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { InviteClubStaffInputSchema, type InviteClubStaffResponse } from '@functions/_shared/dto/invite-club-staff';
import { createClient } from '@/lib/supabase/client';

type RoleOption = {
  id: string;
  name: string;
};

type InviteErrorResponse = {
  error?: string;
  details?: Record<string, string[]>;
};

export function InviteStaffForm({
  tenantId,
  roles,
}: {
  tenantId: string;
  roles: RoleOption[];
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [setupLink, setSetupLink] = useState<string | null>(null);

  function toggleRole(roleId: string) {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSuccessMsg(null);
    setSetupLink(null);

    const parsed = InviteClubStaffInputSchema.safeParse({
      tenantId,
      fullName,
      email,
      phone,
      roleIds: selectedRoleIds,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError('Session expired. Please sign in again.');
        return;
      }

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/invite-club-staff`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(parsed.data),
        },
      );

      const body = (await res.json()) as InviteClubStaffResponse | InviteErrorResponse;

      if (!res.ok) {
        const failure = body as InviteErrorResponse;
        setError(failure.error ?? 'Failed to invite staff member');
        if (failure.details) setFieldErrors(failure.details);
        return;
      }

      const result = body as InviteClubStaffResponse;
      setSetupLink(result.setupLink ?? null);
      setSuccessMsg(
        result.invitedNewUser
          ? `Staff account created for ${parsed.data.email}. Send them the setup link below.`
          : `${parsed.data.email} was added to your club staff.`,
      );
      setFullName('');
      setEmail('');
      setPhone('');
      setSelectedRoleIds([]);
      router.refresh();
    } catch {
      setError('Network error while calling invite-club-staff');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded border p-4">
      <h2 className="text-lg font-medium">Invite Staff Member</h2>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Full Name</label>
          <input
            type="text"
            required
            placeholder="Niran Gatekeeper"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.fullName && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Email</label>
          <input
            type="email"
            required
            placeholder="staff@club.local"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.email && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.email[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Phone</label>
          <input
            type="tel"
            required
            placeholder="+66899998888"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.phone[0]}</p>
          )}
        </div>
      </div>

      <div>
        <label className="mb-2 block text-sm font-medium">Assign Roles</label>
        <div className="flex flex-wrap gap-3">
          {roles.map((role) => (
            <label
              key={role.id}
              className="flex cursor-pointer items-center gap-2 rounded border px-3 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                checked={selectedRoleIds.includes(role.id)}
                onChange={() => toggleRole(role.id)}
              />
              <span>{role.name}</span>
            </label>
          ))}
        </div>
        {fieldErrors.roleIds && (
          <p className="mt-1 text-xs text-red-600">{fieldErrors.roleIds[0]}</p>
        )}
      </div>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {successMsg && <p className="rounded bg-green-50 p-3 text-sm text-green-800">{successMsg}</p>}
      {setupLink && (
        <div className="rounded bg-green-50 p-3 text-sm text-green-800">
          <p className="mb-1">One-time setup link:</p>
          <a
            href={setupLink}
            target="_blank"
            rel="noreferrer"
            className="break-all underline"
          >
            {setupLink}
          </a>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="rounded bg-black px-5 py-2 text-sm text-white disabled:opacity-50"
      >
        {loading ? 'Sending invite...' : 'Invite Staff'}
      </button>
    </form>
  );
}
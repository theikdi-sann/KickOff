'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type StaffOption = {
  id: string;
  name: string;
  email: string;
  canScan: boolean;
};

type GateOption = {
  id: string;
  name: string;
  code: string | null;
  zoneName: string | null;
};

type Assignment = {
  staffId: string;
  gateId: string;
};

export function GateAssignments({
  tenantId,
  matchId,
  staff,
  gates,
  assignments,
}: {
  tenantId: string;
  matchId: string;
  staff: StaffOption[];
  gates: GateOption[];
  assignments: Assignment[];
}) {
  const router = useRouter();
  const assignedStaffIds = useMemo(
    () => new Set(assignments.map((assignment) => assignment.staffId)),
    [assignments],
  );
  const scanCapableStaff = useMemo(
    () => staff.filter((member) => member.canScan),
    [staff],
  );
  const availableStaff = useMemo(
    () => scanCapableStaff.filter((member) => !assignedStaffIds.has(member.id)),
    [scanCapableStaff, assignedStaffIds],
  );

  const [staffId, setStaffId] = useState(availableStaff[0]?.id ?? '');
  const [gateId, setGateId] = useState(gates[0]?.id ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const staffById = useMemo(
    () => new Map(staff.map((member) => [member.id, member])),
    [staff],
  );
  const gateById = useMemo(
    () => new Map(gates.map((gate) => [gate.id, gate])),
    [gates],
  );

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!staffId || !gateId) {
      setError('Select a staff member and a gate.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: insertError } = await supabase.from('gate_assignments').insert({
        tenant_id: tenantId,
        match_id: matchId,
        staff_id: staffId,
        gate_id: gateId,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleRemove(targetStaffId: string) {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: deleteError } = await supabase
        .from('gate_assignments')
        .delete()
        .eq('tenant_id', tenantId)
        .eq('match_id', matchId)
        .eq('staff_id', targetStaffId);

      if (deleteError) {
        setError(deleteError.message);
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded border">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-neutral-50">
            <tr>
              <th className="px-4 py-2 font-medium">Staff</th>
              <th className="px-4 py-2 font-medium">Gate</th>
              <th className="px-4 py-2 font-medium">Zone</th>
              <th className="px-4 py-2 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {assignments.map((assignment) => {
              const member = staffById.get(assignment.staffId);
              const gate = gateById.get(assignment.gateId);
              if (!member || !gate) return null;
              return (
                <tr key={assignment.staffId}>
                  <td className="px-4 py-2">
                    <div className="font-medium">{member.name}</div>
                    <div className="text-xs text-neutral-500">{member.email}</div>
                  </td>
                  <td className="px-4 py-2">
                    {gate.code ? `${gate.code} — ` : ''}
                    {gate.name}
                  </td>
                  <td className="px-4 py-2 text-neutral-600">{gate.zoneName ?? '—'}</td>
                  <td className="px-4 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemove(assignment.staffId)}
                      disabled={loading}
                      className="rounded border px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
            {assignments.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-3 text-sm text-neutral-500">
                  No staff assigned to gates for this match yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {gates.length === 0 ? (
        <p className="rounded border bg-neutral-50 p-4 text-sm text-neutral-600">
          This match has no venue gates. Add gates under Venues &amp; Gates first.
        </p>
      ) : availableStaff.length === 0 ? (
        <p className="rounded border bg-neutral-50 p-4 text-sm text-neutral-600">
          {staff.length === 0
            ? 'There are no active staff to assign.'
            : scanCapableStaff.length === 0
              ? 'No active staff hold SCAN_TICKETS or OVERRIDE_CHECKIN. Grant one of those capabilities first.'
              : 'Every scan-capable staff member is already assigned to a gate for this match.'}
        </p>
      ) : (
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-600">Staff</label>
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className="rounded border px-3 py-2 text-sm"
            >
              {availableStaff.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} ({member.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-neutral-600">Gate</label>
            <select
              value={gateId}
              onChange={(e) => setGateId(e.target.value)}
              className="rounded border px-3 py-2 text-sm"
            >
              {gates.map((gate) => (
                <option key={gate.id} value={gate.id}>
                  {gate.code ? `${gate.code} — ` : ''}
                  {gate.name}
                  {gate.zoneName ? ` (${gate.zoneName})` : ''}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Assign'}
          </button>
        </form>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

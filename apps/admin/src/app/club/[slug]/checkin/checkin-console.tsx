'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

type MatchOption = {
  id: string;
  label: string;
  venueId: string | null;
};

type GateOption = {
  id: string;
  name: string;
  code: string | null;
  zoneName: string | null;
  venueId: string | null;
};

type Assignment = {
  matchId: string;
  gateId: string;
};

const resultStyles: Record<string, string> = {
  VALID_ENTRY: 'border-green-300 bg-green-50 text-green-800',
  OVERRIDE_ENTRY: 'border-blue-300 bg-blue-50 text-blue-800',
  DUPLICATE: 'border-amber-300 bg-amber-50 text-amber-800',
  WRONG_GATE: 'border-red-300 bg-red-50 text-red-800',
  WRONG_MATCH: 'border-red-300 bg-red-50 text-red-800',
  INVALID_STATUS: 'border-red-300 bg-red-50 text-red-800',
};

const resultLabels: Record<string, string> = {
  VALID_ENTRY: 'Valid entry',
  OVERRIDE_ENTRY: 'Override entry recorded',
  DUPLICATE: 'Duplicate — already checked in',
  WRONG_GATE: 'Wrong gate for this ticket’s zone',
  WRONG_MATCH: 'Wrong match',
  INVALID_STATUS: 'Ticket is not valid for entry',
};

export function CheckinConsole({
  tenantId,
  canOverride,
  matches,
  gates,
  assignments,
}: {
  tenantId: string;
  canOverride: boolean;
  matches: MatchOption[];
  gates: GateOption[];
  assignments: Assignment[];
}) {
  const router = useRouter();
  const [matchId, setMatchId] = useState(matches[0]?.id ?? '');
  const [gateId, setGateId] = useState('');
  const [token, setToken] = useState('');
  const [isOverride, setIsOverride] = useState(false);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ result: string; scannedAt: string } | null>(null);

  const matchAssignments = useMemo(
    () => assignments.filter((assignment) => assignment.matchId === matchId),
    [assignments, matchId],
  );

  const availableGates = useMemo(() => {
    const match = matches.find((item) => item.id === matchId);
    if (!match?.venueId) return [];
    const venueGates = gates.filter((gate) => gate.venueId === match.venueId);
    if (matchAssignments.length === 0) return [];
    const allowed = new Set(matchAssignments.map((assignment) => assignment.gateId));
    return venueGates.filter((gate) => allowed.has(gate.id));
  }, [gates, matchAssignments, matchId, matches]);

  useEffect(() => {
    if (!availableGates.some((gate) => gate.id === gateId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- keep the select in sync with the match's gates
      setGateId(availableGates[0]?.id ?? '');
    }
  }, [availableGates, gateId]);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!matchId) {
      setError('Select a match.');
      return;
    }
    if (!gateId) {
      setError('Select an assigned gate.');
      return;
    }
    if (!token.trim()) {
      setError('Enter or scan a ticket token.');
      return;
    }
    if (isOverride && !reason.trim()) {
      setError('An override reason is required.');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc('scan_ticket_by_token', {
        p_tenant_id: tenantId,
        p_match_id: matchId,
        p_qr_token: token.trim(),
        p_gate_id: gateId,
        p_is_override: isOverride,
        p_override_reason: isOverride ? reason.trim() : undefined,
      });

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        setError('Scan returned no result.');
        return;
      }

      setResult({ result: row.scan_result, scannedAt: row.scanned_at });
      setToken('');
      setReason('');
      setIsOverride(false);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  const selectedMatch = matches.find((match) => match.id === matchId);
  const hasAssignment = matchAssignments.length > 0;

  return (
    <section className="space-y-4 rounded border p-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Match</label>
          <select
            value={matchId}
            onChange={(e) => setMatchId(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          >
            {matches.length === 0 && <option value="">No upcoming matches</option>}
            {matches.map((match) => (
              <option key={match.id} value={match.id}>
                {match.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Gate</label>
          <select
            value={gateId}
            onChange={(e) => setGateId(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
            disabled={availableGates.length === 0}
          >
            {availableGates.length === 0 && <option value="">No assigned gates</option>}
            {availableGates.map((gate) => (
              <option key={gate.id} value={gate.id}>
                {gate.code ? `${gate.code} — ` : ''}
                {gate.name}
                {gate.zoneName ? ` (${gate.zoneName})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedMatch && !hasAssignment && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
          You have no gate assignment for this match, so scanning is disabled. Ask a
          manager to assign you to a gate.
        </p>
      )}

      <form onSubmit={handleScan} className="space-y-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Ticket QR token</label>
          <input
            type="text"
            autoFocus
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste or scan the ticket token"
            className="w-full rounded border px-3 py-2 font-mono text-sm"
          />
        </div>

        {canOverride && (
          <div className="space-y-2 rounded border bg-neutral-50 p-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isOverride}
                onChange={(e) => setIsOverride(e.target.checked)}
              />
              Override check-in
            </label>
            {isOverride && (
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Override reason (required)"
                className="w-full rounded border px-3 py-2 text-sm"
              />
            )}
          </div>
        )}

        {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {result && (
          <div
            className={`rounded border p-3 text-sm ${
              resultStyles[result.result] ?? 'border-neutral-300 bg-neutral-50'
            }`}
          >
            <div className="font-semibold">
              {resultLabels[result.result] ?? result.result}
            </div>
            <div className="text-xs opacity-80">
              {new Date(result.scannedAt).toLocaleString()}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !matchId || !gateId}
          className="rounded bg-black px-5 py-2 text-sm text-white disabled:opacity-50"
        >
          {loading ? 'Scanning...' : 'Scan ticket'}
        </button>
      </form>
    </section>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { QrScanner } from './qr-scanner';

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

/**
 * Normalise whatever the camera read. The fan pass encodes the raw token, but
 * a QR could also hold a deep link. We only strip obvious URL wrapping and let
 * the server reject unknown values so all ticket validation stays in the RPC.
 */
function normaliseToken(raw: string): string {
  const value = raw.trim();
  if (!value) return '';

  try {
    const url = new URL(value);
    const fromQuery =
      url.searchParams.get('token') ?? url.searchParams.get('qr');
    if (fromQuery?.trim()) return fromQuery.trim();

    const last = url.pathname.split('/').filter(Boolean).pop();
    if (last) return decodeURIComponent(last);
  } catch {
    // Not a URL — treat as a raw token.
  }

  return value;
}

function playFeedback(scanResult: string) {
  const success = scanResult === 'VALID_ENTRY' || scanResult === 'OVERRIDE_ENTRY';

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(success ? 80 : [60, 60, 60]);
    } catch {
      // Vibration is best-effort only.
    }
  }

  try {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;

    const context = new AudioCtor();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = success ? 880 : 220;
    gain.gain.value = 0.08;
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + (success ? 0.14 : 0.3));
    oscillator.onended = () => void context.close();
  } catch {
    // Audio is best-effort only.
  }
}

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
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const loadingRef = useRef(false);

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

  // Changing the match or gate invalidates any previous scan and stops the
  // camera so the operator never scans against the wrong context.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset scan context when the selection changes
    setCameraActive(false);
    setCameraError(null);
    setResult(null);
    setError(null);
  }, [matchId, gateId]);

  // Release the camera when the tab is backgrounded.
  useEffect(() => {
    if (!cameraActive) return;

    function handleVisibility() {
      if (document.visibilityState === 'hidden') setCameraActive(false);
    }

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [cameraActive]);

  async function submitToken(rawToken: string): Promise<boolean> {
    if (loadingRef.current) return false;

    setError(null);
    setResult(null);

    if (!matchId) {
      setError('Select a match.');
      return false;
    }
    if (!gateId) {
      setError('Select an assigned gate.');
      return false;
    }

    const cleaned = normaliseToken(rawToken);
    if (!cleaned) {
      setError('Enter or scan a ticket token.');
      return false;
    }
    if (isOverride && !reason.trim()) {
      setError('An override reason is required.');
      return false;
    }

    loadingRef.current = true;
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc('scan_ticket_by_token', {
        p_tenant_id: tenantId,
        p_match_id: matchId,
        p_qr_token: cleaned,
        p_gate_id: gateId,
        p_is_override: isOverride,
        p_override_reason: isOverride ? reason.trim() : undefined,
      });

      if (rpcError) {
        setError(rpcError.message);
        playFeedback('ERROR');
        return false;
      }

      const row = Array.isArray(data) ? data[0] : data;
      if (!row) {
        setError('Scan returned no result.');
        playFeedback('ERROR');
        return false;
      }

      setResult({ result: row.scan_result, scannedAt: row.scanned_at });
      setToken('');
      setReason('');
      setIsOverride(false);
      playFeedback(row.scan_result);
      router.refresh();
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Scan failed.');
      playFeedback('ERROR');
      return false;
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  async function handleManualScan(e: React.FormEvent) {
    e.preventDefault();
    await submitToken(token);
  }

  async function handleDecoded(text: string) {
    // Stop the camera immediately so one activation produces one scan request.
    setCameraActive(false);
    await submitToken(text);
  }

  function startCamera() {
    setCameraError(null);
    setError(null);
    setResult(null);
    setCameraActive(true);
  }

  const selectedMatch = matches.find((match) => match.id === matchId);
  const hasAssignment = matchAssignments.length > 0;
  const canUseCamera = Boolean(matchId && gateId && hasAssignment);

  return (
    <section className="panel space-y-4 p-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="label">Match</label>
          <select
            value={matchId}
            onChange={(e) => setMatchId(e.target.value)}
            className="input"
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
          <label className="label">Gate</label>
          <select
            value={gateId}
            onChange={(e) => setGateId(e.target.value)}
            className="input"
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
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
          You have no gate assignment for this match, so scanning is disabled. Ask a
          manager to assign you to a gate.
        </p>
      )}

      {hasAssignment && (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-800">Camera scanner</div>
              <div className="text-xs text-slate-500">
                Point the camera at the fan&apos;s pass QR. One scan is read per activation.
              </div>
            </div>
            {cameraActive ? (
              <button
                type="button"
                onClick={() => setCameraActive(false)}
                className="btn-ghost"
              >
                Stop camera
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                disabled={!canUseCamera || loading}
                className="btn-ghost"
              >
                {result ? 'Scan next' : 'Start camera'}
              </button>
            )}
          </div>

          {cameraActive && (
            <QrScanner
              onDecode={(text) => void handleDecoded(text)}
              onError={(message) => {
                setCameraError(message);
                setCameraActive(false);
              }}
            />
          )}

          {cameraError && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {cameraError}
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleManualScan} className="space-y-3">
        <div>
          <label className="label">Ticket QR token</label>
          <input
            type="text"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste or scan the ticket token"
            className="w-full rounded border px-3 py-2 font-mono text-sm"
          />
        </div>

        {canOverride && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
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
                className="input"
              />
            )}
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {result && (
          <div
            className={`rounded-xl border border-slate-200 p-4 text-base ${
              resultStyles[result.result] ?? 'border-neutral-300 bg-slate-50'
            }`}
          >
            <div className="text-lg font-bold">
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
          className="btn-primary"
        >
          {loading ? 'Scanning...' : 'Scan ticket'}
        </button>
      </form>
    </section>
  );
}

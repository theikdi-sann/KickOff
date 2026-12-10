'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  GenerateSeatsInputSchema,
  SeatTypeSchema,
  UpdateSeatInputSchema,
  UpdateSeatsBulkInputSchema,
  type SeatType,
} from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

type ZoneOption = {
  id: string;
  name: string;
  capacity: number | null;
  seatCount: number;
  activeCount: number;
};

type SeatRow = {
  id: string;
  row_label: string;
  seat_number: number;
  seat_label: string;
  seat_type: SeatType;
  is_active: boolean;
};

type SeatDraft = {
  seatLabel: string;
  seatType: SeatType;
  isActive: boolean;
};

const SEAT_TYPE_LABELS: Record<SeatType, string> = {
  STANDARD: 'Standard',
  WHEELCHAIR: 'Wheelchair',
  COMPANION: 'Companion',
  OBSTRUCTED_VIEW: 'Obstructed view',
  VIP: 'VIP',
};

export function SeatManager({
  tenantId,
  zones,
}: {
  tenantId: string;
  zones: ZoneOption[];
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? '');
  const [startRow, setStartRow] = useState('A');
  const [rowCount, setRowCount] = useState('10');
  const [seatsPerRow, setSeatsPerRow] = useState('20');
  const [seatType, setSeatType] = useState<SeatType>('STANDARD');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [seats, setSeats] = useState<SeatRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, SeatDraft>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [seatError, setSeatError] = useState<string | null>(null);
  const [seatNotice, setSeatNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkType, setBulkType] = useState<SeatType>('STANDARD');

  const loadSeats = useCallback(async () => {
    if (!zoneId) {
      setSeats([]);
      setDrafts({});
      return;
    }

    setSeatsLoading(true);
    setSeatError(null);
    try {
      const { data, error: loadError } = await supabase
        .from('seats')
        .select('id,row_label,seat_number,seat_label,seat_type,is_active')
        .eq('tenant_id', tenantId)
        .eq('zone_id', zoneId)
        .order('row_label')
        .order('seat_number');

      if (loadError) {
        setSeatError(loadError.message);
        return;
      }

      const rows = (data ?? []) as SeatRow[];
      setSeats(rows);
      setDrafts(
        Object.fromEntries(
          rows.map((row) => [
            row.id,
            {
              seatLabel: row.seat_label,
              seatType: row.seat_type,
              isActive: row.is_active,
            },
          ]),
        ),
      );
      setSelected(new Set());
    } finally {
      setSeatsLoading(false);
    }
  }, [supabase, tenantId, zoneId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load the selected zone's seats
    void loadSeats();
  }, [loadSeats]);

  const selectedZone = zones.find((zone) => zone.id === zoneId);
  const activeCount = seats.filter((seat) => seat.is_active).length;
  const inactiveCount = seats.length - activeCount;
  const capacity = selectedZone?.capacity ?? null;
  const remaining = capacity === null ? null : capacity - activeCount;

  const preview = useMemo(() => {
    const rows = Number(rowCount);
    const perRow = Number(seatsPerRow);
    if (!Number.isFinite(rows) || !Number.isFinite(perRow) || rows < 1 || perRow < 1) {
      return 0;
    }
    return Math.min(rows, 26) * Math.min(perRow, 200);
  }, [rowCount, seatsPerRow]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const parsed = GenerateSeatsInputSchema.safeParse({
      tenantId,
      zoneId,
      startRow,
      rowCount,
      seatsPerRow,
      seatType,
    });

    if (!parsed.success) {
      setError(
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid input',
      );
      return;
    }

    const startCode = parsed.data.startRow.charCodeAt(0);
    const requested = [];

    for (let row = 0; row < parsed.data.rowCount; row++) {
      const rowLabel = String.fromCharCode(startCode + row);
      for (let number = 1; number <= parsed.data.seatsPerRow; number++) {
        requested.push({
          tenant_id: parsed.data.tenantId,
          zone_id: parsed.data.zoneId,
          row_label: rowLabel,
          seat_number: number,
          seat_label: `${rowLabel}${number}`,
          seat_type: parsed.data.seatType,
        });
      }
    }

    setLoading(true);
    try {
      // Check the current zone state first so the UI can print the exact
      // remaining count; the database trigger still enforces the same limit
      // under a row lock for concurrent writers.
      const { data: existingRows, error: existingError } = await supabase
        .from('seats')
        .select('row_label,seat_number,is_active')
        .eq('tenant_id', tenantId)
        .eq('zone_id', parsed.data.zoneId);

      if (existingError) {
        setError(existingError.message);
        return;
      }

      const existing = existingRows ?? [];
      const existingKeys = new Set(
        existing.map((row) => `${row.row_label}:${row.seat_number}`),
      );
      const newSeats = requested.filter(
        (seat) => !existingKeys.has(`${seat.row_label}:${seat.seat_number}`),
      );

      const activeNow = existing.filter((row) => row.is_active).length;
      const remainingNow =
        capacity === null ? Number.POSITIVE_INFINITY : capacity - activeNow;

      if (newSeats.length > remainingNow) {
        setError(
          `Cannot create ${newSeats.length.toLocaleString()} seats: more than capacity. ` +
            `Only ${Math.max(remainingNow, 0).toLocaleString()} seat(s) left in this zone.`,
        );
        return;
      }

      if (newSeats.length === 0) {
        setNotice('No new seats to create; every seat in this range already exists.');
        return;
      }

      const { error: insertError } = await supabase.from('seats').insert(newSeats);

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setNotice(
        `Created ${newSeats.length.toLocaleString()} seats.` +
          `${
            capacity === null
              ? ''
              : ` ${Math.max(capacity - activeNow - newSeats.length, 0).toLocaleString()} seat(s) left.`
          }`,
      );
      await loadSeats();
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  function updateDraft(id: string, patch: Partial<SeatDraft>) {
    setDrafts((current) => {
      const existing = current[id];
      if (!existing) return current;
      return {
        ...current,
        [id]: {
          seatLabel: patch.seatLabel ?? existing.seatLabel,
          seatType: patch.seatType ?? existing.seatType,
          isActive: patch.isActive ?? existing.isActive,
        },
      };
    });
  }

  async function saveSeat(seat: SeatRow) {
    const draft = drafts[seat.id];
    if (!draft) return;

    setSeatError(null);
    setSeatNotice(null);

    const parsed = UpdateSeatInputSchema.safeParse({
      tenantId,
      seatId: seat.id,
      seatLabel: draft.seatLabel,
      seatType: draft.seatType,
      isActive: draft.isActive,
    });

    if (!parsed.success) {
      setSeatError(
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid input',
      );
      return;
    }

    setSavingId(seat.id);
    try {
      const { error: updateError } = await supabase
        .from('seats')
        .update({
          seat_label: parsed.data.seatLabel,
          seat_type: parsed.data.seatType,
          is_active: parsed.data.isActive,
        })
        .eq('tenant_id', tenantId)
        .eq('id', parsed.data.seatId);

      if (updateError) {
        setSeatError(updateError.message);
        return;
      }

      setSeatNotice(`Saved ${parsed.data.seatLabel}.`);
      await loadSeats();
      router.refresh();
    } finally {
      setSavingId(null);
    }
  }

  function toggleSelected(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected((current) => {
      if (current.size === seats.length) return new Set();
      return new Set(seats.map((seat) => seat.id));
    });
  }

  async function applyBulk(patch: { seatType?: SeatType; isActive?: boolean }) {
    setSeatError(null);
    setSeatNotice(null);

    const parsed = UpdateSeatsBulkInputSchema.safeParse({
      tenantId,
      seatIds: [...selected],
      seatType: patch.seatType,
      isActive: patch.isActive,
    });

    if (!parsed.success) {
      setSeatError(
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid input',
      );
      return;
    }

    setBulkBusy(true);
    try {
      const update: { seat_type?: SeatType; is_active?: boolean } = {};
      if (parsed.data.seatType !== undefined) update.seat_type = parsed.data.seatType;
      if (parsed.data.isActive !== undefined) update.is_active = parsed.data.isActive;

      const { error: updateError } = await supabase
        .from('seats')
        .update(update)
        .eq('tenant_id', tenantId)
        .in('id', parsed.data.seatIds);

      if (updateError) {
        setSeatError(updateError.message);
        return;
      }

      setSeatNotice(`Updated ${parsed.data.seatIds.length.toLocaleString()} seat(s).`);
      await loadSeats();
      router.refresh();
    } finally {
      setBulkBusy(false);
    }
  }

  if (zones.length === 0) {
    return (
      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
        Create a zone before generating seats.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="panel space-y-3 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex-1 space-y-1">
            <span className="text-xs font-medium text-slate-600">Zone</span>
            <select
              value={zoneId}
              onChange={(e) => {
                setZoneId(e.target.value);
                setError(null);
                setNotice(null);
                setSeatError(null);
                setSeatNotice(null);
              }}
              className="input w-full"
            >
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </label>
          {selectedZone && (
            <p className="text-sm text-slate-600">
              <span className="font-medium">{activeCount.toLocaleString()}</span> active ·{' '}
              <span className="font-medium">{inactiveCount.toLocaleString()}</span> inactive ·{' '}
              {capacity === null ? (
                <span>Unlimited capacity</span>
              ) : (
                <span className={remaining !== null && remaining < 0 ? 'text-red-600' : ''}>
                  Capacity {capacity.toLocaleString()} ·{' '}
                  {remaining !== null && remaining >= 0
                    ? `${remaining.toLocaleString()} seats left`
                    : `${Math.abs(remaining ?? 0).toLocaleString()} over capacity`}
                </span>
              )}
            </p>
          )}
        </div>
      </div>

      <form onSubmit={handleGenerate} className="panel space-y-3 p-5">
        <h3 className="font-medium">Generate Seats</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            maxLength={1}
            placeholder="Start row (A)"
            value={startRow}
            onChange={(e) => setStartRow(e.target.value.toUpperCase())}
            className="input font-mono text-sm"
          />
          <input
            type="number"
            min={1}
            max={26}
            required
            placeholder="Rows"
            value={rowCount}
            onChange={(e) => setRowCount(e.target.value)}
            className="input"
          />
          <input
            type="number"
            min={1}
            max={200}
            required
            placeholder="Seats per row"
            value={seatsPerRow}
            onChange={(e) => setSeatsPerRow(e.target.value)}
            className="input"
          />
          <select
            value={seatType}
            onChange={(e) => setSeatType(e.target.value as SeatType)}
            className="input"
          >
            {SeatTypeSchema.options.map((option) => (
              <option key={option} value={option}>
                {SEAT_TYPE_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        {notice && <p className="text-xs text-green-700">{notice}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={loading} className="btn-primary">
            {loading ? 'Generating...' : 'Generate seats'}
          </button>
          <span className="text-xs text-slate-500">
            {preview.toLocaleString()} seats requested
          </span>
        </div>
      </form>

      <div className="panel space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-medium">Seats ({seats.length.toLocaleString()})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkType}
              onChange={(e) => setBulkType(e.target.value as SeatType)}
              className="input"
              disabled={selected.size === 0 || bulkBusy}
            >
              {SeatTypeSchema.options.map((option) => (
                <option key={option} value={option}>
                  {SEAT_TYPE_LABELS[option]}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={selected.size === 0 || bulkBusy}
              onClick={() => void applyBulk({ seatType: bulkType })}
              className="btn-ghost"
            >
              Apply type
            </button>
            <button
              type="button"
              disabled={selected.size === 0 || bulkBusy}
              onClick={() => void applyBulk({ isActive: true })}
              className="btn-ghost"
            >
              Activate
            </button>
            <button
              type="button"
              disabled={selected.size === 0 || bulkBusy}
              onClick={() => void applyBulk({ isActive: false })}
              className="btn-ghost"
            >
              Deactivate
            </button>
          </div>
        </div>

        {seatError && <p className="text-xs text-red-600">{seatError}</p>}
        {seatNotice && <p className="text-xs text-green-700">{seatNotice}</p>}

        {seatsLoading ? (
          <p className="text-sm text-slate-500">Loading seats...</p>
        ) : seats.length === 0 ? (
          <p className="text-sm text-slate-500">No seats in this zone yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selected.size === seats.length}
                      onChange={toggleAll}
                    />
                  </th>
                  <th className="px-3 py-2 font-medium">Row</th>
                  <th className="px-3 py-2 font-medium">No.</th>
                  <th className="px-3 py-2 font-medium">Label</th>
                  <th className="px-3 py-2 font-medium">Type</th>
                  <th className="px-3 py-2 font-medium">Active</th>
                  <th className="px-3 py-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {seats.map((seat) => {
                  const draft = drafts[seat.id];
                  if (!draft) return null;
                  const dirty =
                    draft.seatLabel !== seat.seat_label ||
                    draft.seatType !== seat.seat_type ||
                    draft.isActive !== seat.is_active;

                  return (
                    <tr key={seat.id}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={selected.has(seat.id)}
                          onChange={() => toggleSelected(seat.id)}
                        />
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">{seat.row_label}</td>
                      <td className="px-3 py-2 font-mono text-xs">{seat.seat_number}</td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={draft.seatLabel}
                          onChange={(e) =>
                            updateDraft(seat.id, { seatLabel: e.target.value })
                          }
                          className="input w-24"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={draft.seatType}
                          onChange={(e) =>
                            updateDraft(seat.id, {
                              seatType: e.target.value as SeatType,
                            })
                          }
                          className="input"
                        >
                          {SeatTypeSchema.options.map((option) => (
                            <option key={option} value={option}>
                              {SEAT_TYPE_LABELS[option]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={draft.isActive}
                          onChange={(e) =>
                            updateDraft(seat.id, { isActive: e.target.checked })
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          disabled={!dirty || savingId === seat.id}
                          onClick={() => void saveSeat(seat)}
                          className="text-xs font-medium text-slate-600 hover:underline disabled:opacity-40"
                        >
                          {savingId === seat.id ? 'Saving...' : dirty ? 'Save' : 'Saved'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

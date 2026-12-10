'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  GenerateSeatsInputSchema,
  SeatTypeSchema,
  UpdateSeatInputSchema,
  UpdateSeatsBulkInputSchema,
  type SeatType,
} from '@kickoff/shared';
import { Badge } from '@/components/ui';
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

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

const SEAT_TYPE_LABELS: Record<SeatType, string> = {
  STANDARD: 'Standard',
  WHEELCHAIR: 'Wheelchair',
  COMPANION: 'Companion',
  OBSTRUCTED_VIEW: 'Obstructed view',
  VIP: 'VIP',
};

const PAGE_SIZES = [25, 50, 100];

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

  // Table view state
  const [search, setSearch] = useState('');
  const [rowFilter, setRowFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | SeatType>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0] ?? 25);
  const [editingId, setEditingId] = useState<string | null>(null);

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
      setEditingId(null);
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

  const rowOptions = useMemo(
    () =>
      [...new Set(seats.map((seat) => seat.row_label))].sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true }),
      ),
    [seats],
  );

  const filteredSeats = useMemo(() => {
    const query = search.trim().toLowerCase();
    return seats.filter((seat) => {
      if (rowFilter !== 'ALL' && seat.row_label !== rowFilter) return false;
      if (typeFilter !== 'ALL' && seat.seat_type !== typeFilter) return false;
      if (statusFilter === 'ACTIVE' && !seat.is_active) return false;
      if (statusFilter === 'INACTIVE' && seat.is_active) return false;
      if (!query) return true;
      return (
        seat.seat_label.toLowerCase().includes(query) ||
        seat.row_label.toLowerCase().includes(query) ||
        String(seat.seat_number) === query
      );
    });
  }, [rowFilter, search, seats, statusFilter, typeFilter]);

  const totalFiltered = filteredSeats.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pageSeats = filteredSeats.slice(pageStart, pageStart + pageSize);
  const filtersActive =
    search.trim() !== '' ||
    rowFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const pageAllSelected =
    pageSeats.length > 0 && pageSeats.every((seat) => selected.has(seat.id));

  function resetView() {
    setPage(1);
    setEditingId(null);
  }

  function clearFilters() {
    setSearch('');
    setRowFilter('ALL');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    resetView();
  }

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

  function resetDraft(id: string) {
    const seat = seats.find((row) => row.id === id);
    if (!seat) return;
    setDrafts((current) => ({
      ...current,
      [id]: {
        seatLabel: seat.seat_label,
        seatType: seat.seat_type,
        isActive: seat.is_active,
      },
    }));
  }

  function startEdit(seat: SeatRow) {
    if (editingId && editingId !== seat.id) resetDraft(editingId);
    setEditingId(seat.id);
  }

  function cancelEdit(seat: SeatRow) {
    resetDraft(seat.id);
    setEditingId(null);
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
      setEditingId(null);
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

  function togglePage() {
    setSelected((current) => {
      const next = new Set(current);
      if (pageAllSelected) {
        for (const seat of pageSeats) next.delete(seat.id);
      } else {
        for (const seat of pageSeats) next.add(seat.id);
      }
      return next;
    });
  }

  function selectAllFiltered() {
    setSelected(new Set(filteredSeats.map((seat) => seat.id)));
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

      // Chunk so a large "select all filtered" stays under request URL limits.
      const ids = parsed.data.seatIds;
      const chunkSize = 500;
      for (let index = 0; index < ids.length; index += chunkSize) {
        const chunk = ids.slice(index, index + chunkSize);
        const { error: updateError } = await supabase
          .from('seats')
          .update(update)
          .eq('tenant_id', tenantId)
          .in('id', chunk);

        if (updateError) {
          setSeatError(updateError.message);
          return;
        }
      }

      setSeatNotice(`Updated ${parsed.data.seatIds.length.toLocaleString()} seat(s).`);
      setEditingId(null);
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
                setRowFilter('ALL');
                setEditingId(null);
                setPage(1);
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
          <h3 className="font-medium">
            Seats <span className="text-slate-400">({seats.length.toLocaleString()})</span>
          </h3>
          <span className="text-xs text-slate-500">
            {filtersActive
              ? `${totalFiltered.toLocaleString()} of ${seats.length.toLocaleString()} shown`
              : `${filteredSeats.length.toLocaleString()} seats`}
          </span>
        </div>

        {seatError && <p className="text-xs text-red-600">{seatError}</p>}
        {seatNotice && <p className="text-xs text-green-700">{seatNotice}</p>}

        {/* Filters */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetView();
              }}
              placeholder="Search label, row or number"
              className="input !pl-8"
            />
          </label>
          <select
            value={rowFilter}
            onChange={(e) => {
              setRowFilter(e.target.value);
              resetView();
            }}
            className="input"
          >
            <option value="ALL">All rows</option>
            {rowOptions.map((row) => (
              <option key={row} value={row}>
                Row {row}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'ALL' | SeatType);
              resetView();
            }}
            className="input"
          >
            <option value="ALL">All seat types</option>
            {SeatTypeSchema.options.map((option) => (
              <option key={option} value={option}>
                {SEAT_TYPE_LABELS[option]}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                resetView();
              }}
              className="input flex-1"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active only</option>
              <option value="INACTIVE">Inactive only</option>
            </select>
            {filtersActive ? (
              <button
                type="button"
                onClick={clearFilters}
                className="btn-ghost whitespace-nowrap !px-3 !py-2 text-xs"
                title="Clear filters"
              >
                <RotateCcw size={13} />
                Clear
              </button>
            ) : null}
          </div>
        </div>

        {/* Bulk actions */}
        {selected.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2">
            <span className="text-xs font-semibold text-sky-800">
              {selected.size.toLocaleString()} selected
            </span>
            <select
              value={bulkType}
              onChange={(e) => setBulkType(e.target.value as SeatType)}
              className="input !w-auto !py-1.5 text-xs"
              disabled={bulkBusy}
            >
              {SeatTypeSchema.options.map((option) => (
                <option key={option} value={option}>
                  {SEAT_TYPE_LABELS[option]}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulk({ seatType: bulkType })}
              className="btn-ghost !px-3 !py-1.5 text-xs"
            >
              Apply type
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulk({ isActive: true })}
              className="btn-ghost !px-3 !py-1.5 text-xs"
            >
              Activate
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void applyBulk({ isActive: false })}
              className="btn-ghost !px-3 !py-1.5 text-xs"
            >
              Deactivate
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={selectAllFiltered}
              className="text-xs font-medium text-sky-700 hover:underline"
            >
              Select all filtered
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className="ml-auto flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              <X size={12} />
              Clear
            </button>
          </div>
        ) : null}

        {seatsLoading ? (
          <p className="text-sm text-slate-500">Loading seats...</p>
        ) : seats.length === 0 ? (
          <p className="text-sm text-slate-500">No seats in this zone yet.</p>
        ) : (
          <>
            <div className="table-wrap max-h-[65vh] overflow-y-auto rounded-xl border border-slate-100">
              <table className="table">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="w-10 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={pageAllSelected}
                        onChange={togglePage}
                        aria-label="Select current page"
                      />
                    </th>
                    <th className="px-3 py-2 font-medium">Seat</th>
                    <th className="px-3 py-2 font-medium">Row</th>
                    <th className="px-3 py-2 font-medium">No.</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody>
                  {pageSeats.map((seat) => {
                    const draft = drafts[seat.id];
                    if (!draft) return null;
                    const editing = editingId === seat.id;
                    const dirty =
                      draft.seatLabel !== seat.seat_label ||
                      draft.seatType !== seat.seat_type ||
                      draft.isActive !== seat.is_active;

                    if (editing) {
                      return (
                        <tr key={seat.id} className="bg-sky-50/40">
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={selected.has(seat.id)}
                              onChange={() => toggleSelected(seat.id)}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={draft.seatLabel}
                              onChange={(e) =>
                                updateDraft(seat.id, { seatLabel: e.target.value })
                              }
                              className="input !w-28 !px-2 !py-1.5 text-sm"
                              aria-label="Seat label"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">{seat.row_label}</td>
                          <td className="px-3 py-2 font-mono text-xs">{seat.seat_number}</td>
                          <td className="px-3 py-2">
                            <select
                              value={draft.seatType}
                              onChange={(e) =>
                                updateDraft(seat.id, {
                                  seatType: e.target.value as SeatType,
                                })
                              }
                              className="input !py-1.5 text-xs"
                              aria-label="Seat type"
                            >
                              {SeatTypeSchema.options.map((option) => (
                                <option key={option} value={option}>
                                  {SEAT_TYPE_LABELS[option]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <label className="flex items-center gap-1.5 text-xs text-slate-600">
                              <input
                                type="checkbox"
                                checked={draft.isActive}
                                onChange={(e) =>
                                  updateDraft(seat.id, { isActive: e.target.checked })
                                }
                              />
                              Active
                            </label>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={!dirty || savingId === seat.id}
                                onClick={() => void saveSeat(seat)}
                                className="inline-flex items-center gap-1 rounded-lg bg-pitch px-2.5 py-1.5 text-xs font-semibold text-[color:var(--brand-on-primary,#fff)] disabled:opacity-40"
                              >
                                <Check size={13} />
                                {savingId === seat.id ? 'Saving...' : 'Save'}
                              </button>
                              <button
                                type="button"
                                onClick={() => cancelEdit(seat)}
                                disabled={savingId === seat.id}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
                              >
                                <X size={13} />
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={seat.id} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selected.has(seat.id)}
                            onChange={() => toggleSelected(seat.id)}
                          />
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-800">
                          {seat.seat_label}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs text-slate-500">
                          {seat.row_label}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs text-slate-500">
                          {seat.seat_number}
                        </td>
                        <td className="px-3 py-2">
                          <Badge tone="neutral" className="!text-[10px]">
                            {SEAT_TYPE_LABELS[seat.seat_type]}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          {seat.is_active ? (
                            <Badge tone="success" className="!text-[10px]">
                              Active
                            </Badge>
                          ) : (
                            <Badge tone="neutral" className="!text-[10px]">
                              Inactive
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => startEdit(seat)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil size={12} />
                            Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {totalFiltered === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-sm text-slate-500">
                        No seats match these filters.{' '}
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="font-medium text-slate-700 hover:underline"
                        >
                          Clear filters
                        </button>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalFiltered > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-sm">
                <span className="text-xs text-slate-500">
                  Showing {pageStart + 1}–{Math.min(pageStart + pageSize, totalFiltered)} of{' '}
                  {totalFiltered.toLocaleString()}
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-slate-500">
                    Rows
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value));
                        setPage(1);
                        setEditingId(null);
                      }}
                      className="input !w-auto !py-1.5 text-xs"
                    >
                      {PAGE_SIZES.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPage((current) => Math.max(1, current - 1));
                      setEditingId(null);
                    }}
                    disabled={currentPage <= 1}
                    className="btn-ghost !px-2 !py-1.5 text-xs"
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="text-xs text-slate-500">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPage((current) => Math.min(totalPages, current + 1));
                      setEditingId(null);
                    }}
                    disabled={currentPage >= totalPages}
                    className="btn-ghost !px-2 !py-1.5 text-xs"
                    aria-label="Next page"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

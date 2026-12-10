'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Armchair, Banknote, CircleDollarSign, RefreshCw, Search, TrendingUp } from 'lucide-react';
import { Badge, Card, CardHeader, StatCard } from '@/components/ui';
import { cn } from '@/components/ui/cn';
import { createClient } from '@/lib/supabase/client';

type SeatStatus = 'AVAILABLE' | 'HELD' | 'SOLD';

type Seat = {
  id: string;
  zoneId: string;
  rowLabel: string;
  seatNumber: number;
  seatLabel: string;
  seatType: string;
  status: SeatStatus;
  checkedIn: boolean;
};

type Zone = {
  id: string;
  name: string;
  code: string | null;
  zoneType: string;
  capacity: number | null;
  price: number | null;
  isPriced: boolean;
  seatsTotal: number;
  available: number;
  held: number;
  sold: number;
};

type SeatMap = {
  generatedAt: string;
  currency: string;
  feeBps: number;
  matchId: string;
  matchStatus: string;
  venueId: string | null;
  revenue: number;
  platformFee: number;
  profit: number;
  summary: {
    seatsTotal: number;
    available: number;
    held: number;
    sold: number;
    checkedIn: number;
  };
  zones: Zone[];
  seats: Seat[];
};

const STATUS_LABEL: Record<SeatStatus, string> = {
  AVAILABLE: 'Available',
  HELD: 'Held',
  SOLD: 'Sold',
};

const SEAT_STYLE: Record<SeatStatus, string> = {
  AVAILABLE: 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100',
  HELD: 'border-amber-400 bg-amber-100 text-amber-900 hover:bg-amber-200',
  SOLD: 'border-slate-200 bg-slate-100 text-slate-400 opacity-60 hover:opacity-80',
};

const LEGEND: Array<{ status: SeatStatus; className: string }> = [
  { status: 'AVAILABLE', className: 'border-emerald-300 bg-emerald-50' },
  { status: 'HELD', className: 'border-amber-400 bg-amber-100' },
  { status: 'SOLD', className: 'border-slate-200 bg-slate-100 opacity-60' },
];

function formatMoney(value: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

export function MatchSeatSales({
  tenantId,
  matchId,
  hasVenue,
}: {
  tenantId: string;
  matchId: string;
  hasVenue: boolean;
}) {
  const [data, setData] = useState<SeatMap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | SeatStatus>('ALL');
  const [search, setSearch] = useState('');
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!hasVenue) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const { data: result, error: rpcError } = await supabase.rpc('admin_match_seat_map', {
      p_tenant_id: tenantId,
      p_match_id: matchId,
    });

    if (rpcError) {
      setError(rpcError.message);
      setLoading(false);
      return;
    }

    setData(result as unknown as SeatMap);
    setError(null);
    setLoading(false);
  }, [hasVenue, matchId, tenantId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial seat map load
    void load();
  }, [load]);

  // Keep the dashboard live while the tab is visible.
  useEffect(() => {
    if (!hasVenue) return;
    const tick = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const timer = window.setInterval(tick, 15_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [hasVenue, load]);

  const zones = useMemo(() => data?.zones ?? [], [data?.zones]);
  const activeZone = useMemo(() => {
    if (zones.length === 0) return null;
    return zones.find((zone) => zone.id === selectedZoneId) ?? zones[0];
  }, [selectedZoneId, zones]);

  const zoneSeats = useMemo(
    () => (data?.seats ?? []).filter((seat) => seat.zoneId === activeZone?.id),
    [activeZone?.id, data?.seats],
  );

  const rows = useMemo(() => {
    const byRow = new Map<string, Seat[]>();
    for (const seat of zoneSeats) {
      const list = byRow.get(seat.rowLabel) ?? [];
      list.push(seat);
      byRow.set(seat.rowLabel, list);
    }
    return [...byRow.entries()]
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([label, seats]) => ({
        label,
        seats: seats.sort((a, b) => a.seatNumber - b.seatNumber),
      }));
  }, [zoneSeats]);

  const selectedSeat = useMemo(
    () => data?.seats.find((seat) => seat.id === selectedSeatId) ?? null,
    [data?.seats, selectedSeatId],
  );
  const selectedSeatZone = useMemo(
    () => zones.find((zone) => zone.id === selectedSeat?.zoneId) ?? null,
    [selectedSeat?.zoneId, zones],
  );

  const matchesFilters = useCallback(
    (seat: Seat) => {
      if (statusFilter !== 'ALL' && seat.status !== statusFilter) return false;
      const query = search.trim().toLowerCase();
      if (!query) return true;
      return (
        seat.seatLabel.toLowerCase().includes(query) ||
        String(seat.seatNumber) === query
      );
    },
    [search, statusFilter],
  );

  if (!hasVenue) {
    return (
      <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        No venue is set for this match, so there are no seats to map.
      </p>
    );
  }

  if (loading && !data) {
    return <p className="p-4 text-sm text-slate-500">Loading seat sales…</p>;
  }

  if (error && !data) {
    return (
      <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
      </p>
    );
  }

  if (data && data.summary.seatsTotal === 0) {
    return (
      <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        This venue has no active seats yet. Generate seats under Venues &amp; Gates first.
      </p>
    );
  }

  const summary = data?.summary;
  const currency = data?.currency ?? 'THB';

  return (
    <div className="space-y-4">
      {/* Summary + revenue */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Available"
          value={summary?.available ?? 0}
          hint={`of ${summary?.seatsTotal ?? 0} seats`}
          icon={<Armchair size={18} />}
        />
        <StatCard
          label="Held"
          value={summary?.held ?? 0}
          hint="Awaiting payment"
          tone="warning"
          icon={<CircleDollarSign size={18} />}
        />
        <StatCard
          label="Sold"
          value={summary?.sold ?? 0}
          hint={`${summary?.checkedIn ?? 0} checked in`}
          tone="info"
          icon={<TrendingUp size={18} />}
        />
        <StatCard
          label="Revenue"
          value={formatMoney(Number(data?.revenue ?? 0), currency)}
          hint="Paid tickets"
          icon={<Banknote size={18} />}
        />
        <StatCard
          label="Profit"
          value={formatMoney(Number(data?.profit ?? 0), currency)}
          hint={`After ${((data?.feeBps ?? 0) / 100).toFixed(2)}% platform fee`}
          icon={<TrendingUp size={18} />}
        />
      </div>

      <Card>
        <CardHeader
          title="Seat Sales"
          description="Live, read-only view of every seat for this match. Colours show available, held and sold."
          action={
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">
                {data
                  ? `Updated ${new Date(data.generatedAt).toLocaleTimeString()}`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() => void load()}
                className="btn-ghost !px-3 !py-1.5 text-xs"
                disabled={loading}
              >
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>
          }
        />

        {error ? (
          <p className="px-5 pt-3 text-xs text-red-600">{error}</p>
        ) : null}

        {/* Zone selector */}
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3">
          {zones.map((zone) => {
            const active = zone.id === activeZone?.id;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => {
                  setSelectedZoneId(zone.id);
                  setSelectedSeatId(null);
                }}
                className={cn(
                  'rounded-xl border px-3 py-2 text-left transition',
                  active
                    ? 'border-pitch bg-pitch/5'
                    : 'border-slate-200 bg-white hover:border-slate-300',
                )}
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  {zone.code ? (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                      {zone.code}
                    </span>
                  ) : null}
                  {zone.name}
                  {!zone.isPriced ? (
                    <Badge tone="neutral" className="!py-0 !text-[10px]">
                      Not on sale
                    </Badge>
                  ) : null}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {zone.available} available · {zone.held} held · {zone.sold} sold
                </span>
              </button>
            );
          })}
        </div>

        {/* Controls */}
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              {LEGEND.map((item) => (
                <span key={item.status} className="flex items-center gap-1.5 text-xs text-slate-600">
                  <span className={cn('h-3.5 w-3.5 rounded border', item.className)} />
                  {STATUS_LABEL[item.status]}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(['ALL', 'AVAILABLE', 'HELD', 'SOLD'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setStatusFilter(value)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-semibold transition',
                    statusFilter === value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700',
                  )}
                >
                  {value === 'ALL' ? 'All' : STATUS_LABEL[value]}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
            <Search size={14} className="text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Find seat (e.g. A12)"
              className="w-40 bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </label>
        </div>

        {/* Seat grid */}
        <div className="px-5 py-4">
          {activeZone ? (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span className="font-semibold text-slate-900">{activeZone.name}</span>
                <span>·</span>
                <span>
                  {activeZone.isPriced && activeZone.price != null
                    ? formatMoney(Number(activeZone.price), currency)
                    : 'No price set'}
                </span>
                <span>·</span>
                <span>{activeZone.seatsTotal} seats</span>
              </div>

              {rows.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                  No active seats in this zone.
                </p>
              ) : (
                <div className="overflow-x-auto pb-2">
                  <div className="inline-block min-w-full space-y-1.5">
                    {rows.map((row) => (
                      <div key={row.label} className="flex items-center gap-1.5">
                        <span className="w-7 shrink-0 text-right text-[11px] font-semibold text-slate-400">
                          {row.label}
                        </span>
                        <div className="flex gap-1.5">
                          {row.seats.map((seat) => {
                            const visible = matchesFilters(seat);
                            return (
                              <button
                                key={seat.id}
                                type="button"
                                onClick={() => setSelectedSeatId(seat.id)}
                                title={`${seat.seatLabel} · ${STATUS_LABEL[seat.status]}${
                                  seat.checkedIn ? ' · Checked in' : ''
                                }`}
                                aria-label={`Seat ${seat.seatLabel}, ${STATUS_LABEL[seat.status]}`}
                                className={cn(
                                  'relative flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold transition',
                                  SEAT_STYLE[seat.status],
                                  !visible && 'invisible',
                                  selectedSeatId === seat.id &&
                                    'ring-2 ring-sky-500 ring-offset-1',
                                )}
                              >
                                {seat.seatNumber}
                                {seat.checkedIn ? (
                                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-sky-600" />
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              This venue has no zones yet.
            </p>
          )}
        </div>

        {/* Seat detail */}
        {selectedSeat ? (
          <div className="border-t border-slate-100 px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <span className="font-semibold text-slate-900">
                Seat {selectedSeat.seatLabel}
              </span>
              <span className="text-slate-500">
                Row {selectedSeat.rowLabel} · {selectedSeatZone?.name ?? '—'}
              </span>
              <span className="text-slate-500">{selectedSeat.seatType}</span>
              <Badge
                tone={
                  selectedSeat.status === 'AVAILABLE'
                    ? 'success'
                    : selectedSeat.status === 'HELD'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {STATUS_LABEL[selectedSeat.status]}
                {selectedSeat.checkedIn ? ' · Checked in' : ''}
              </Badge>
              {selectedSeatZone?.isPriced && selectedSeatZone.price != null ? (
                <span className="text-slate-500">
                  {formatMoney(Number(selectedSeatZone.price), currency)}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setSelectedSeatId(null)}
                className="ml-auto text-xs text-slate-500 hover:underline"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}

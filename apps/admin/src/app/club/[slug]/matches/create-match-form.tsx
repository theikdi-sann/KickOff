'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreateMatchInputSchema, MatchStatusSchema } from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

type VenueOption = {
  id: string;
  name: string;
};

function toIso(value: string): string | undefined {
  return value ? new Date(value).toISOString() : undefined;
}

function subtractMinutes(value: string, minutes: number): string {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '';
  return new Date(time - minutes * 60_000).toLocaleString();
}

function toLocalInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function shiftMinutesLocal(value: string, minutes: number): string {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '';
  return toLocalInputValue(new Date(time + minutes * 60_000));
}

export function CreateMatchForm({
  tenantId,
  venues,
  homeVenueId,
  gateOpenOffsetMinutes,
}: {
  tenantId: string;
  venues: VenueOption[];
  homeVenueId: string | null;
  gateOpenOffsetMinutes: number;
}) {
  const router = useRouter();
  const [isHomeGame, setIsHomeGame] = useState(true);
  const [venueId, setVenueId] = useState(homeVenueId ?? venues[0]?.id ?? '');
  const [competition, setCompetition] = useState('');
  const [season, setSeason] = useState(String(new Date().getFullYear()));
  const [opponent, setOpponent] = useState('');
  const [opponentShort, setOpponentShort] = useState('');
  const [opponentLogoUrl, setOpponentLogoUrl] = useState('');
  const [kickoffAt, setKickoffAt] = useState('');
  const [salesOpenAt, setSalesOpenAt] = useState('');
  const [salesCloseAt, setSalesCloseAt] = useState('');
  const [status, setStatus] = useState('DRAFT');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const computedGatesOpenAt = kickoffAt
    ? subtractMinutes(kickoffAt, gateOpenOffsetMinutes)
    : null;

  const suggestedSalesCloseAt = kickoffAt
    ? shiftMinutesLocal(kickoffAt, -gateOpenOffsetMinutes)
    : '';
  const salesOpenMax = salesCloseAt
    ? shiftMinutesLocal(salesCloseAt, -1)
    : kickoffAt
      ? shiftMinutesLocal(kickoffAt, -1)
      : undefined;
  const salesCloseMin = salesOpenAt ? shiftMinutesLocal(salesOpenAt, 1) : undefined;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const parsed = CreateMatchInputSchema.safeParse({
      tenantId,
      venueId: venueId || undefined,
      competition,
      season,
      opponent,
      opponentShort,
      opponentLogoUrl: opponentLogoUrl.trim() || undefined,
      isHomeGame,
      kickoffAt: toIso(kickoffAt),
      salesOpenAt: toIso(salesOpenAt),
      salesCloseAt: toIso(salesCloseAt),
      status,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      // `gates_open_at` is intentionally omitted: the `matches` trigger derives
      // it from the tenant's gate opening policy.
      const { error: insertError } = await supabase.from('matches').insert({
        tenant_id: parsed.data.tenantId,
        venue_id: parsed.data.venueId ?? null,
        competition: parsed.data.competition,
        season: parsed.data.season,
        opponent: parsed.data.opponent,
        opponent_short: parsed.data.opponentShort,
        opponent_logo_url: parsed.data.opponentLogoUrl ?? null,
        is_home_game: parsed.data.isHomeGame,
        kick_off_at: parsed.data.kickoffAt,
        sales_open_at: parsed.data.salesOpenAt ?? null,
        sales_close_at: parsed.data.salesCloseAt ?? null,
        status: parsed.data.status,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setCompetition('');
      setOpponent('');
      setOpponentShort('');
      setOpponentLogoUrl('');
      setKickoffAt('');
      setSalesOpenAt('');
      setSalesCloseAt('');
      setStatus('DRAFT');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded border p-4">
      <h2 className="text-lg font-medium">Schedule Match</h2>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium">Competition</label>
          <input
            type="text"
            required
            placeholder="Thai League 1"
            value={competition}
            onChange={(e) => setCompetition(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          />
          {fieldErrors.competition && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.competition[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Season</label>
          <input
            type="text"
            required
            placeholder="2026"
            value={season}
            onChange={(e) => setSeason(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          />
          {fieldErrors.season && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.season[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Opponent</label>
          <input
            type="text"
            required
            placeholder="Buriram United"
            value={opponent}
            onChange={(e) => setOpponent(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          />
          {fieldErrors.opponent && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.opponent[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Opponent Short Name</label>
          <input
            type="text"
            required
            placeholder="BRU"
            value={opponentShort}
            onChange={(e) => setOpponentShort(e.target.value.toUpperCase())}
            className="w-full rounded border px-3 py-2 text-sm font-mono"
          />
          {fieldErrors.opponentShort && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.opponentShort[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Opponent Logo URL</label>
          <input
            type="url"
            placeholder="https://example.com/logo.png"
            value={opponentLogoUrl}
            onChange={(e) => setOpponentLogoUrl(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          />
          {fieldErrors.opponentLogoUrl && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.opponentLogoUrl[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Home / Away</label>
          <select
            value={isHomeGame ? 'HOME' : 'AWAY'}
            onChange={(e) => {
              const nextHome = e.target.value === 'HOME';
              setIsHomeGame(nextHome);
              // Home matches default to the club's home stadium.
              setVenueId(nextHome ? (homeVenueId ?? venues[0]?.id ?? '') : '');
            }}
            className="w-full rounded border px-3 py-2 text-sm"
          >
            <option value="HOME">Home</option>
            <option value="AWAY">Away</option>
          </select>
          {isHomeGame && !homeVenueId && (
            <p className="mt-1 text-xs text-amber-700">
              No default home stadium is set. Mark one under Venues &amp; Gates, or
              pick a venue manually.
            </p>
          )}
          <p className="mt-1 text-xs text-neutral-500">
            Away venues can be stored as normal venues under Venues &amp; Gates,
            then priced per zone like home games.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Venue</label>
          <select
            required={isHomeGame}
            value={venueId}
            onChange={(e) => setVenueId(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          >
            <option value="" disabled={isHomeGame}>
              {isHomeGame ? 'Select venue' : 'No venue yet'}
            </option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          {fieldErrors.venueId && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.venueId[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Kickoff Date &amp; Time</label>
          <input
            type="datetime-local"
            required
            value={kickoffAt}
            onChange={(e) => {
              const value = e.target.value;
              setKickoffAt(value);
              // Decision C: suggest closing sales when gates open.
              if (value && !salesCloseAt) {
                setSalesCloseAt(shiftMinutesLocal(value, -gateOpenOffsetMinutes));
              }
            }}
            className="w-full rounded border px-3 py-2 text-sm"
          />
          {fieldErrors.kickoffAt && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.kickoffAt[0]}</p>
          )}
          <p className="mt-1 text-xs text-neutral-500">
            {computedGatesOpenAt
              ? `Gates open ${computedGatesOpenAt} (${gateOpenOffsetMinutes} min before kickoff, from the club policy).`
              : 'Gates open time will be derived from the club gate policy.'}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Ticket Sales Open</label>
          <input
            type="datetime-local"
            max={salesOpenMax}
            value={salesOpenAt}
            onChange={(e) => setSalesOpenAt(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          />
          {fieldErrors.salesOpenAt && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.salesOpenAt[0]}</p>
          )}
          <p className="mt-1 text-xs text-neutral-500">
            Must be before sales close and kickoff.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Ticket Sales Close</label>
          <input
            type="datetime-local"
            min={salesCloseMin}
            max={kickoffAt || undefined}
            value={salesCloseAt}
            onChange={(e) => setSalesCloseAt(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          />
          {fieldErrors.salesCloseAt && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.salesCloseAt[0]}</p>
          )}
          <div className="mt-1 flex items-center gap-2">
            <p className="text-xs text-neutral-500">On or before kickoff.</p>
            {suggestedSalesCloseAt && (
              <button
                type="button"
                onClick={() => setSalesCloseAt(suggestedSalesCloseAt)}
                className="text-xs font-medium text-neutral-700 underline"
              >
                Use gates-open time
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded border px-3 py-2 text-sm"
          >
            {MatchStatusSchema.options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {fieldErrors.status && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.status[0]}</p>
          )}
        </div>
      </div>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <button
        type="submit"
        disabled={loading || (isHomeGame && venues.length === 0)}
        className="rounded bg-black px-5 py-2 text-sm text-white disabled:opacity-50"
      >
        {loading ? 'Creating...' : 'Create Match'}
      </button>
    </form>
  );
}

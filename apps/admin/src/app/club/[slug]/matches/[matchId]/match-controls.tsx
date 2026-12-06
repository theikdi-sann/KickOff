'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UpsertMatchZonePriceInputSchema } from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

export function MatchStatusButton({
  matchId,
  currentStatus,
}: {
  matchId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canToggle = currentStatus === 'DRAFT' || currentStatus === 'SCHEDULED';
  const nextStatus = currentStatus === 'SCHEDULED' ? 'DRAFT' : 'SCHEDULED';

  async function handleToggle() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from('matches')
        .update({ status: nextStatus })
        .eq('id', matchId);

      if (updateError) {
        setError(updateError.message);
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1 text-right">
      <button
        type="button"
        onClick={handleToggle}
        disabled={loading || !canToggle}
        className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {loading
          ? 'Updating...'
          : !canToggle
            ? `Status: ${currentStatus}`
            : currentStatus === 'SCHEDULED'
              ? 'Revert to Draft'
              : 'Publish (Schedule)'}
      </button>
      {!canToggle && (
        <p className="text-xs text-neutral-500">Only Draft and Scheduled can be toggled here.</p>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function ZonePriceRow({
  tenantId,
  matchId,
  zone,
  currency,
  initialPrice,
}: {
  tenantId: string;
  matchId: string;
  zone: {
    id: string;
    code: string | null;
    name: string;
    zone_type: string;
    capacity: number | null;
  };
  currency: string;
  initialPrice: number | null;
}) {
  const router = useRouter();
  const [priceMajor, setPriceMajor] = useState(
    initialPrice !== null ? String(initialPrice) : '',
  );
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    const parsed = UpsertMatchZonePriceInputSchema.safeParse({
      tenantId,
      matchId,
      zoneId: zone.id,
      priceMajor,
    });

    if (!parsed.success) {
      setError(Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid price');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: upsertError } = await supabase.from('match_zone_prices').upsert(
        {
          tenant_id: parsed.data.tenantId,
          match_id: parsed.data.matchId,
          zone_id: parsed.data.zoneId,
          price: parsed.data.priceMajor,
          is_active: parsed.data.isActive,
        },
        { onConflict: 'tenant_id,match_id,zone_id' },
      );

      if (upsertError) {
        setError(upsertError.message);
        return;
      }

      setSaved(true);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <tr className="border-b">
      <td className="px-4 py-2 font-mono text-xs">{zone.code ?? '—'}</td>
      <td className="px-4 py-2 font-medium">{zone.name}</td>
      <td className="px-4 py-2 text-xs text-neutral-600">{zone.zone_type}</td>
      <td className="px-4 py-2 text-neutral-600">
        {zone.capacity?.toLocaleString() ?? '—'}
      </td>
      <td className="px-4 py-2">
        <form onSubmit={handleSave} className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            step="0.01"
            required
            placeholder="0.00"
            value={priceMajor}
            onChange={(e) => {
              setPriceMajor(e.target.value);
              setSaved(false);
            }}
            className="w-28 rounded border px-2 py-1 text-sm"
          />
          <span className="text-xs text-neutral-500">{currency}</span>
          <button
            type="submit"
            disabled={loading}
            className="rounded border px-3 py-1 text-xs font-medium hover:bg-neutral-100 disabled:opacity-50"
          >
            {loading ? '...' : 'Save'}
          </button>
          {saved && <span className="text-xs text-green-700">Saved</span>}
          {error && <span className="text-xs text-red-600">{error}</span>}
        </form>
      </td>
    </tr>
  );
}

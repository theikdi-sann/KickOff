'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SetGateOpenOffsetInputSchema } from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

export function GatePolicyForm({
  tenantId,
  initialOffsetMinutes,
}: {
  tenantId: string;
  initialOffsetMinutes: number;
}) {
  const router = useRouter();
  const [minutes, setMinutes] = useState(String(initialOffsetMinutes));
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    const parsed = SetGateOpenOffsetInputSchema.safeParse({ tenantId, minutes });
    if (!parsed.success) {
      setError(Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid value');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc('set_gate_open_offset', {
        p_tenant_id: parsed.data.tenantId,
        p_minutes: parsed.data.minutes,
      });

      if (rpcError) {
        setError(rpcError.message);
        return;
      }

      setSaved(true);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-3 rounded border bg-neutral-50 p-4"
    >
      <div className="flex-1">
        <h2 className="text-sm font-medium">Gate Opening Policy</h2>
        <p className="mt-0.5 text-xs text-neutral-600">
          Gates open this many minutes before kickoff. New matches use it automatically.
        </p>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium">Minutes before kickoff</label>
        <input
          type="number"
          min={0}
          max={1440}
          step={1}
          required
          value={minutes}
          onChange={(e) => {
            setMinutes(e.target.value);
            setSaved(false);
          }}
          className="w-32 rounded border px-3 py-1.5 text-sm"
        />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="rounded bg-black px-4 py-1.5 text-sm text-white disabled:opacity-50"
      >
        {loading ? 'Saving...' : 'Save policy'}
      </button>
      {saved && <span className="pb-2 text-xs text-green-700">Saved</span>}
      {error && <span className="pb-2 text-xs text-red-600">{error}</span>}
    </form>
  );
}

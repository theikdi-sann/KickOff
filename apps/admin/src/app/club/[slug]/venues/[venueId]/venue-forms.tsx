'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreateZoneInputSchema, CreateGateInputSchema } from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

type ZoneOption = {
  id: string;
  name: string;
};

export function CreateZoneForm({
  tenantId,
  venueId,
}: {
  tenantId: string;
  venueId: string;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [zoneType, setZoneType] = useState<'SEATED' | 'GENERAL_ADMISSION'>('SEATED');
  const [capacity, setCapacity] = useState('500');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = CreateZoneInputSchema.safeParse({
      tenantId,
      venueId,
      name,
      code,
      zoneType,
      capacity,
    });

    if (!parsed.success) {
      setError(Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid input');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: insertError } = await supabase.from('zones').insert({
        tenant_id: parsed.data.tenantId,
        venue_id: parsed.data.venueId,
        name: parsed.data.name,
        code: parsed.data.code,
        zone_type: parsed.data.zoneType,
        capacity: parsed.data.capacity,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setName('');
      setCode('');
      setCapacity('500');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded border p-4">
      <h3 className="font-medium">Add Zone</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <input
          type="text"
          required
          placeholder="Zone Name (e.g. Zone A)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          placeholder="Code (e.g. ZA)"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="rounded border px-3 py-2 text-sm font-mono"
        />
        <select
          value={zoneType}
          onChange={(e) => setZoneType(e.target.value as 'SEATED' | 'GENERAL_ADMISSION')}
          className="rounded border px-3 py-2 text-sm"
        >
          <option value="SEATED">Seated</option>
          <option value="GENERAL_ADMISSION">General Admission</option>
        </select>
        <input
          type="number"
          min={1}
          required
          placeholder="Capacity"
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
        />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="rounded bg-black px-4 py-1.5 text-sm text-white disabled:opacity-50"
      >
        {loading ? 'Adding...' : 'Add Zone'}
      </button>
    </form>
  );
}

export function CreateGateForm({
  tenantId,
  zones,
}: {
  tenantId: string;
  zones: ZoneOption[];
}) {
  const router = useRouter();
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? '');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = CreateGateInputSchema.safeParse({
      tenantId,
      zoneId,
      name,
      code,
    });

    if (!parsed.success) {
      setError(Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid input');
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: insertError } = await supabase.from('gates').insert({
        tenant_id: parsed.data.tenantId,
        zone_id: parsed.data.zoneId,
        name: parsed.data.name,
        code: parsed.data.code,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setName('');
      setCode('');
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded border p-4">
      <h3 className="font-medium">Add Entry Gate</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <select
          value={zoneId}
          onChange={(e) => setZoneId(e.target.value)}
          required
          className="rounded border px-3 py-2 text-sm"
        >
          <option value="" disabled>
            Select zone
          </option>
          {zones.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          required
          placeholder="Gate Name (e.g. North Gate 1)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded border px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          placeholder="Code (e.g. G-N1)"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="rounded border px-3 py-2 text-sm font-mono"
        />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="rounded bg-black px-4 py-1.5 text-sm text-white disabled:opacity-50"
      >
        {loading ? 'Adding...' : 'Add Gate'}
      </button>
    </form>
  );
}

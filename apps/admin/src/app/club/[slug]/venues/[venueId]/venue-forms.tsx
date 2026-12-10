'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CreateZoneInputSchema,
  CreateGateInputSchema,
  UpdateZoneInputSchema,
} from '@kickoff/shared';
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
    <form onSubmit={handleSubmit} className="panel space-y-3 p-5">
      <h3 className="font-medium">Add Zone</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <input
          type="text"
          required
          placeholder="Zone Name (e.g. Zone A)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="input"
        />
        <input
          type="text"
          required
          placeholder="Code (e.g. ZA)"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="input font-mono text-sm"
        />
        <select
          value={zoneType}
          onChange={(e) => setZoneType(e.target.value as 'SEATED' | 'GENERAL_ADMISSION')}
          className="input"
        >
          <option value="SEATED">Seated</option>
          <option value="GENERAL_ADMISSION">General Admission</option>
        </select>
        <input
          type="number"
          min={0}
          required
          placeholder="Capacity"
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          className="input"
        />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="btn-primary"
      >
        {loading ? 'Adding...' : 'Add Zone'}
      </button>
    </form>
  );
}

type ZoneType = 'SEATED' | 'GENERAL_ADMISSION';

export type EditableZone = {
  id: string;
  name: string;
  code: string | null;
  zoneType: ZoneType;
  capacity: number | null;
  activeSeatCount: number;
};

export function EditZoneForm({
  tenantId,
  venueId,
  zone,
}: {
  tenantId: string;
  venueId: string;
  zone: EditableZone;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(zone.name);
  const [code, setCode] = useState(zone.code ?? '');
  const [zoneType, setZoneType] = useState<ZoneType>(zone.zoneType);
  const [capacity, setCapacity] = useState(
    zone.capacity === null ? '' : String(zone.capacity),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openForm() {
    setName(zone.name);
    setCode(zone.code ?? '');
    setZoneType(zone.zoneType);
    setCapacity(zone.capacity === null ? '' : String(zone.capacity));
    setError(null);
    setOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = UpdateZoneInputSchema.safeParse({
      tenantId,
      venueId,
      zoneId: zone.id,
      name,
      code,
      zoneType,
      capacity: capacity.trim() === '' ? null : Number(capacity),
    });

    if (!parsed.success) {
      setError(
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ?? 'Invalid input',
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from('zones')
        .update({
          name: parsed.data.name,
          code: parsed.data.code,
          zone_type: parsed.data.zoneType,
          capacity: parsed.data.capacity,
        })
        .eq('tenant_id', tenantId)
        .eq('venue_id', venueId)
        .eq('id', zone.id);

      if (updateError) {
        // Surface the database's capacity guard verbatim.
        setError(updateError.message);
        return;
      }

      setOpen(false);
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  const parsedCapacity = capacity.trim() === '' ? null : Number(capacity);
  const summary =
    parsedCapacity === null || !Number.isFinite(parsedCapacity)
      ? `${zone.activeSeatCount.toLocaleString()} active seats · unlimited capacity`
      : `${zone.activeSeatCount.toLocaleString()} active seats · ${
          parsedCapacity >= zone.activeSeatCount
            ? `${(parsedCapacity - zone.activeSeatCount).toLocaleString()} seats left`
            : 'below current active seats'
        }`;

  return (
    <>
      <button
        type="button"
        onClick={openForm}
        className="text-xs font-medium text-slate-600 hover:underline"
      >
        Edit
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleSubmit}
            className="panel w-full max-w-lg space-y-3 bg-white p-5"
          >
            <h3 className="font-medium">Edit Zone</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Zone Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input"
              />
              <input
                type="text"
                required
                placeholder="Code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="input font-mono text-sm"
              />
              <select
                value={zoneType}
                onChange={(e) => setZoneType(e.target.value as ZoneType)}
                className="input"
              >
                <option value="SEATED">Seated</option>
                <option value="GENERAL_ADMISSION">General Admission</option>
              </select>
              <input
                type="number"
                min={0}
                placeholder="Unlimited"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="input"
              />
            </div>
            <p className="text-xs text-slate-500">{summary}</p>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex items-center gap-3">
              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? 'Saving...' : 'Save Zone'}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => setOpen(false)}
                className="text-xs text-slate-500 hover:underline"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </>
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
    <form onSubmit={handleSubmit} className="panel space-y-3 p-5">
      <h3 className="font-medium">Add Entry Gate</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <select
          value={zoneId}
          onChange={(e) => setZoneId(e.target.value)}
          required
          className="input"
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
          className="input"
        />
        <input
          type="text"
          required
          placeholder="Code (e.g. G-N1)"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="input font-mono text-sm"
        />
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="btn-primary"
      >
        {loading ? 'Adding...' : 'Add Gate'}
      </button>
    </form>
  );
}

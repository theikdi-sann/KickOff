'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreateVenueInputSchema } from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

export function CreateVenueForm({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [capacity, setCapacity] = useState('15000');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSuccessMsg(null);

    const parsed = CreateVenueInputSchema.safeParse({
      tenantId,
      name,
      city: city.trim() || undefined,
      address: address.trim() || undefined,
      capacity,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    // `venues.city` is NOT NULL in the database, so the optional DTO field
    // still has to be present before we insert.
    if (!parsed.data.city) {
      setFieldErrors({ city: ['City is required.'] });
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: insertError } = await supabase.from('venues').insert({
        tenant_id: parsed.data.tenantId,
        name: parsed.data.name,
        city: parsed.data.city,
        address: parsed.data.address ?? null,
        capacity: parsed.data.capacity,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSuccessMsg(`Created venue "${parsed.data.name}".`);
      setName('');
      setCity('');
      setAddress('');
      setCapacity('15000');
      router.refresh();
    } catch {
      setError('Unexpected error while creating venue.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded border p-4">
      <h2 className="text-lg font-medium">Add Venue</h2>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Venue Name</label>
          <input
            type="text"
            required
            placeholder="PAT Stadium"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.name[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">City</label>
          <input
            type="text"
            required
            placeholder="Bangkok"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.city && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.city[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Total Capacity</label>
          <input
            type="number"
            min={1}
            required
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            className="w-full rounded border px-3 py-2"
          />
          {fieldErrors.capacity && (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.capacity[0]}</p>
          )}
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Address (optional)</label>
        <input
          type="text"
          placeholder="Khlong Toei, Bangkok"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full rounded border px-3 py-2"
        />
      </div>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {successMsg && <p className="rounded bg-green-50 p-3 text-sm text-green-800">{successMsg}</p>}

      <button
        type="submit"
        disabled={loading}
        className="rounded bg-black px-5 py-2 text-sm text-white disabled:opacity-50"
      >
        {loading ? 'Creating...' : 'Create Venue'}
      </button>
    </form>
  );
}
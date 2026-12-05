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
  const [isHome, setIsHome] = useState(false);
  const [isDefault, setIsDefault] = useState(false);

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
      isHome,
      isDefault,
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
        is_home: parsed.data.isHome,
        is_default: parsed.data.isDefault,
      });

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSuccessMsg(
        parsed.data.isDefault
          ? `Created venue "${parsed.data.name}" as the default home stadium.`
          : parsed.data.isHome
            ? `Created venue "${parsed.data.name}" as a home venue.`
            : `Created venue "${parsed.data.name}".`,
      );
      setName('');
      setCity('');
      setAddress('');
      setCapacity('15000');
      setIsHome(false);
      setIsDefault(false);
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

      <div className="space-y-2 rounded border bg-neutral-50 p-3 text-sm">
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={isHome}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsHome(checked);
              if (!checked) setIsDefault(false);
            }}
            className="mt-0.5"
          />
          <span>
            <span className="font-medium">Home venue</span>
            <span className="mt-0.5 block text-xs text-neutral-600">
              You can have several home venues.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsDefault(checked);
              if (checked) setIsHome(true);
            }}
            className="mt-0.5"
          />
          <span>
            <span className="font-medium">Default home stadium</span>
            <span className="mt-0.5 block text-xs text-neutral-600">
              Only one default is allowed. New home matches use it automatically;
              choosing this replaces the current default.
            </span>
          </span>
        </label>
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
'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  GenerateSeatsInputSchema,
  SeatTypeSchema,
  type SeatType,
} from '@kickoff/shared';
import { createClient } from '@/lib/supabase/client';

type ZoneOption = {
  id: string;
  name: string;
  capacity: number | null;
  seatCount: number;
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
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? '');
  const [startRow, setStartRow] = useState('A');
  const [rowCount, setRowCount] = useState('10');
  const [seatsPerRow, setSeatsPerRow] = useState('20');
  const [seatType, setSeatType] = useState<SeatType>('STANDARD');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const preview = useMemo(() => {
    const rows = Number(rowCount);
    const perRow = Number(seatsPerRow);
    if (!Number.isFinite(rows) || !Number.isFinite(perRow) || rows < 1 || perRow < 1) {
      return 0;
    }
    return Math.min(rows, 26) * Math.min(perRow, 200);
  }, [rowCount, seatsPerRow]);

  async function handleSubmit(e: React.FormEvent) {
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

    const { tenantId: parsedTenantId, zoneId: parsedZoneId, seatType: parsedSeatType } =
      parsed.data;
    const startCode = parsed.data.startRow.charCodeAt(0);
    const seats = [];

    for (let row = 0; row < parsed.data.rowCount; row++) {
      const rowLabel = String.fromCharCode(startCode + row);
      for (let number = 1; number <= parsed.data.seatsPerRow; number++) {
        seats.push({
          tenant_id: parsedTenantId,
          zone_id: parsedZoneId,
          row_label: rowLabel,
          seat_number: number,
          seat_label: `${rowLabel}${number}`,
          seat_type: parsedSeatType,
        });
      }
    }

    setLoading(true);
    try {
      const supabase = createClient();
      // Idempotent: seats that already exist in the range are skipped, so a
      // second generate with the same inputs does not fail on the unique key.
      const { error: upsertError } = await supabase.from('seats').upsert(seats, {
        onConflict: 'tenant_id,zone_id,row_label,seat_number',
        ignoreDuplicates: true,
      });

      if (upsertError) {
        setError(upsertError.message);
        return;
      }

      setNotice(
        `Generated up to ${seats.length.toLocaleString()} seats. Existing seats in the range were left unchanged.`,
      );
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  if (zones.length === 0) {
    return (
      <p className="rounded border bg-neutral-50 p-3 text-sm text-neutral-600">
        Create a zone before generating seats.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="space-y-3 rounded border p-4">
        <h3 className="font-medium">Generate Seats</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <select
            value={zoneId}
            onChange={(e) => setZoneId(e.target.value)}
            required
            className="rounded border px-3 py-2 text-sm"
          >
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            maxLength={1}
            placeholder="Start row (A)"
            value={startRow}
            onChange={(e) => setStartRow(e.target.value.toUpperCase())}
            className="rounded border px-3 py-2 text-sm font-mono"
          />
          <input
            type="number"
            min={1}
            max={26}
            required
            placeholder="Rows"
            value={rowCount}
            onChange={(e) => setRowCount(e.target.value)}
            className="rounded border px-3 py-2 text-sm"
          />
          <input
            type="number"
            min={1}
            max={200}
            required
            placeholder="Seats per row"
            value={seatsPerRow}
            onChange={(e) => setSeatsPerRow(e.target.value)}
            className="rounded border px-3 py-2 text-sm"
          />
          <select
            value={seatType}
            onChange={(e) => setSeatType(e.target.value as SeatType)}
            className="rounded border px-3 py-2 text-sm"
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
          <button
            type="submit"
            disabled={loading}
            className="rounded bg-black px-4 py-1.5 text-sm text-white disabled:opacity-50"
          >
            {loading ? 'Generating...' : 'Generate seats'}
          </button>
          <span className="text-xs text-neutral-500">
            {preview.toLocaleString()} seats will be created
          </span>
        </div>
      </form>

      <div className="overflow-x-auto rounded border">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-neutral-50">
            <tr>
              <th className="px-4 py-2 font-medium">Zone</th>
              <th className="px-4 py-2 font-medium">Capacity</th>
              <th className="px-4 py-2 font-medium">Seats</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {zones.map((zone) => (
              <tr key={zone.id}>
                <td className="px-4 py-2 font-medium">{zone.name}</td>
                <td className="px-4 py-2">{zone.capacity?.toLocaleString() ?? '—'}</td>
                <td className="px-4 py-2">{zone.seatCount.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

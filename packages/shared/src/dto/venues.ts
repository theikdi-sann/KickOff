import { z } from 'zod';

export const CreateVenueInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  name: z.string().trim().min(2, 'Venue name must be at least 2 characters').max(100),
  address: z.string().trim().max(255).optional(),
  city: z.string().trim().max(100).optional(),
  capacity: z.coerce.number().int().positive('Capacity must be greater than 0'),
  isHome: z.boolean().default(false),
  isDefault: z.boolean().default(false),
});

export type CreateVenueInput = z.infer<typeof CreateVenueInputSchema>;

export const CreateZoneInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  venueId: z.string().uuid('Invalid venue ID'),
  name: z.string().trim().min(1, 'Zone name is required').max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Zone code is required')
    .max(20),
  zoneType: z.enum(['SEATED', 'GENERAL_ADMISSION']),
  capacity: z.coerce.number().int().positive('Capacity must be greater than 0'),
});

export type CreateZoneInput = z.infer<typeof CreateZoneInputSchema>;

export const CreateGateInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  zoneId: z.string().uuid('Invalid zone ID'),
  name: z.string().trim().min(1, 'Gate name is required').max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Gate code is required')
    .max(20),
});

export type CreateGateInput = z.infer<typeof CreateGateInputSchema>;

export const SeatTypeSchema = z.enum([
  'STANDARD',
  'WHEELCHAIR',
  'COMPANION',
  'OBSTRUCTED_VIEW',
  'VIP',
]);

export type SeatType = z.infer<typeof SeatTypeSchema>;

/**
 * Bulk seat generation for one zone: rows start at a single letter and run
 * forward, each row gets 1..seatsPerRow numbered seats. The total is bounded
 * so a typo cannot enqueue a six-figure insert.
 */
export const GenerateSeatsInputSchema = z
  .object({
    tenantId: z.string().uuid('Invalid tenant ID'),
    zoneId: z.string().uuid('Invalid zone ID'),
    startRow: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]$/, 'Start row must be a single letter (A–Z)'),
    rowCount: z.coerce.number().int().min(1, 'At least one row').max(26, 'At most 26 rows'),
    seatsPerRow: z.coerce
      .number()
      .int()
      .min(1, 'At least one seat per row')
      .max(200, 'At most 200 seats per row'),
    seatType: SeatTypeSchema.default('STANDARD'),
  })
  .refine(
    ({ startRow, rowCount }) => startRow.charCodeAt(0) + rowCount - 1 <= 'Z'.charCodeAt(0),
    { path: ['rowCount'], message: 'Rows would run past Z; reduce the row count' },
  );

export type GenerateSeatsInput = z.infer<typeof GenerateSeatsInputSchema>;
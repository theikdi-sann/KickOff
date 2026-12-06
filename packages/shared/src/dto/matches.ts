import { z } from 'zod';

export const MatchStatusSchema = z.enum([
  'DRAFT',
  'SCHEDULED',
  'LIVE',
  'FINISHED',
  'POSTPONED',
  'CANCELLED',
]);

const requiredDateTime = z
  .string()
  .trim()
  .min(1, 'Date & time is required')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid date & time');

const optionalDateTime = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined))
  .refine(
    (value) => value === undefined || !Number.isNaN(Date.parse(value)),
    'Invalid date & time',
  );

/**
 * Mirrors the `public.matches` insert shape.
 *
 * Required (NOT NULL without a useful default):
 *   competition, season, opponent, opponent_short, is_home_game, kick_off_at, status
 * Optional (nullable):
 *   venue_id, opponent_logo_url, gates_open_at, sales_open_at, sales_close_at
 *
 * `venue_id` is nullable, but a home game must have one. Away venues can be
 * stored as regular `venues` rows for the club and priced per zone normally.
 */
export const CreateMatchInputSchema = z
  .object({
    tenantId: z.string().uuid('Invalid tenant ID'),
    venueId: z.string().uuid('Invalid venue ID').optional(),
    competition: z.string().trim().min(1, 'Competition is required').max(120),
    season: z.string().trim().min(1, 'Season is required').max(40),
    opponent: z.string().trim().min(1, 'Opponent is required').max(100),
    opponentShort: z
      .string()
      .trim()
      .min(1, 'Opponent short name is required')
      .max(20),
    opponentLogoUrl: z
      .string()
      .trim()
      .url('Invalid logo URL')
      .optional(),
    isHomeGame: z.boolean(),
    kickoffAt: requiredDateTime,
    gatesOpenAt: optionalDateTime,
    salesOpenAt: optionalDateTime,
    salesCloseAt: optionalDateTime,
    status: MatchStatusSchema.default('DRAFT'),
  })
  .refine((data) => !data.isHomeGame || Boolean(data.venueId), {
    message: 'Select a venue for a home match',
    path: ['venueId'],
  })
  .refine(
    (data) => {
      if (!data.salesOpenAt || !data.salesCloseAt) return true;
      return Date.parse(data.salesOpenAt) < Date.parse(data.salesCloseAt);
    },
    {
      message: 'Sales must open before they close',
      path: ['salesCloseAt'],
    },
  )
  .refine(
    (data) => {
      if (!data.salesOpenAt) return true;
      return Date.parse(data.salesOpenAt) < Date.parse(data.kickoffAt);
    },
    {
      message: 'Sales must open before kickoff',
      path: ['salesOpenAt'],
    },
  )
  .refine(
    (data) => {
      if (!data.salesCloseAt) return true;
      return Date.parse(data.salesCloseAt) <= Date.parse(data.kickoffAt);
    },
    {
      message: 'Sales must close on or before kickoff',
      path: ['salesCloseAt'],
    },
  );

export type CreateMatchInput = z.infer<typeof CreateMatchInputSchema>;

/**
 * Tenant-level gate opening policy: how many minutes before kickoff gates
 * open. Applied by the DB trigger when `gates_open_at` is omitted.
 */
export const SetGateOpenOffsetInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  minutes: z.coerce
    .number()
    .int('Minutes must be a whole number')
    .min(0, 'Minutes must be 0 or greater')
    .max(1440, 'Minutes must be 1440 or less'),
});

export type SetGateOpenOffsetInput = z.infer<typeof SetGateOpenOffsetInputSchema>;

export const UpsertMatchZonePriceInputSchema = z.object({
  tenantId: z.string().uuid('Invalid tenant ID'),
  matchId: z.string().uuid('Invalid match ID'),
  zoneId: z.string().uuid('Invalid zone ID'),
  priceMajor: z.coerce.number().min(0, 'Price must be 0 or greater'),
  isActive: z.boolean().default(true),
});

export type UpsertMatchZonePriceInput = z.infer<typeof UpsertMatchZonePriceInputSchema>;

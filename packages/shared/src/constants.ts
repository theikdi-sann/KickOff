/**
 * Shared client constants.
 *
 * Only display-level values live here. Anything the database computes or
 * enforces (prices, TTLs, limits) stays in SQL — `init_migration.sql`
 * (`supabase/migrations/0001_init.sql`) is the single source of truth.
 */

/** Brand copy used across the member app. */
export const CLUB_NAME = 'KickOff';
export const CLUB_TAGLINE = 'Your digital ticket to match day.';

/** Operating timezone for every formatted date/time. */
export const CLUB_TIMEZONE = 'Asia/Bangkok';

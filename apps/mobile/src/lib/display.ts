import { PLATFORM_DISPLAY, type ClubDisplay } from '@kickoff/shared';

/**
 * The club's display config (locale / time zone / currency).
 *
 * Shell state: the `tenants` branding row is not read yet — the query layer
 * is being rebuilt against `supabase/migrations/0001_init.sql`. Until then
 * every screen renders with the platform default (a *default*, not the
 * truth), so swapping this hook's body for a real query is a one-file change.
 */
export function useTenantDisplay(): ClubDisplay {
  return PLATFORM_DISPLAY;
}

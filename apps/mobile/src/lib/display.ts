import { useQuery } from '@tanstack/react-query';
import { PLATFORM_DISPLAY, displayFromTenant, type ClubDisplay } from '@kickoff/shared';
import { supabase } from './supabase';

/** The white-label club this build serves (see `app.config.ts` / `.env`). */
export const CLUB_SLUG = process.env.EXPO_PUBLIC_CLUB_SLUG;

export interface ClubRow {
  id: string;
  slug: string;
  name: string;
  currency: string;
  locale: string;
  timezone: string;
  logo_url: string | null;
  primary_color: string | null;
  app_name: string | null;
  app_icon_url: string | null;
  app_primary_color: string | null;
}

/**
 * The active club's public branding row (`public_tenants`).
 *
 * The mobile session has no tenant claim, so the build's slug is the only
 * selector. The view is `anon, authenticated`-readable and already filters to
 * `status = 'ACTIVE'`; a missing/blank slug leaves the app on the platform
 * default rather than guessing a club.
 */
export function useClub() {
  return useQuery({
    queryKey: ['club', CLUB_SLUG],
    enabled: Boolean(CLUB_SLUG),
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<ClubRow> => {
      if (!CLUB_SLUG) throw new Error('EXPO_PUBLIC_CLUB_SLUG is not set');

      const { data, error } = await supabase
        .from('public_tenants')
        .select('id,slug,name,currency,locale,timezone,logo_url,primary_color,app_name,app_icon_url,app_primary_color')
        .eq('slug', CLUB_SLUG)
        .maybeSingle();

      if (error) throw new Error(error.message);
      if (!data) throw new Error(`Club "${CLUB_SLUG}" is not active`);
      return data;
    },
  });
}

/**
 * The club's display config (locale / time zone / currency).
 *
 * While the club row loads — or if the build has no slug / the read fails —
 * the platform default is used. It is a *default*, not the truth: formatters
 * must keep working before the first paint.
 */
export function useTenantDisplay(): ClubDisplay {
  const { data } = useClub();
  if (!data) return PLATFORM_DISPLAY;

  try {
    return displayFromTenant(data);
  } catch {
    return PLATFORM_DISPLAY;
  }
}

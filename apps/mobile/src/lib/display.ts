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
  /** The club's active home ground, when one is configured. */
  home_venue_name: string | null;
  home_venue_city: string | null;
}

/** What a screen shows for the club: name, crest and home ground. */
export function clubDisplayName(club: ClubRow | null | undefined): string {
  const name = club?.app_name?.trim() || club?.name?.trim();
  return name && name.length > 0 ? name : 'KickOff';
}

/** Remote crest/icon URL, preferring the app icon over the legacy logo. */
export function clubLogoUrl(club: ClubRow | null | undefined): string | null {
  return club?.app_icon_url?.trim() || club?.logo_url?.trim() || null;
}

/** Up to two initials, used when a crest cannot be shown. */
export function clubInitials(club: ClubRow | null | undefined): string {
  const words = clubDisplayName(club)
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const first = words[0];
  if (!first) return 'K';
  if (words.length === 1) return first.slice(0, 2).toUpperCase();
  const second = words[1] ?? '';
  return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
}

/** "Demo Arena · Bangkok", or the venue name alone, or null. */
export function clubVenueLine(club: ClubRow | null | undefined): string | null {
  const name = club?.home_venue_name?.trim();
  const city = club?.home_venue_city?.trim();
  if (name && city) return `${name} · ${city}`;
  return name || null;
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

      // Home ground is optional decoration: a missing venue must never stop the
      // club from loading. Prefer the flagged home/default ground, with a stable
      // tie-break so the same ground is shown on every launch.
      const venue = await supabase
        .from('venues')
        .select('name,city')
        .eq('tenant_id', data.id)
        .eq('status', 'ACTIVE')
        .order('is_home', { ascending: false })
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      return {
        ...data,
        home_venue_name: venue.data?.name ?? null,
        home_venue_city: venue.data?.city ?? null,
      };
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

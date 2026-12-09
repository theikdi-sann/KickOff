import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createClubTheme, type ClubTheme } from '@kickoff/shared';

const ClubThemeContext = createContext<ClubTheme>(createClubTheme());

/**
 * Provides the build's club accent to every screen below it.
 *
 * Phase 2 wires this to `public_tenants.app_primary_color`; screens can then
 * replace hardcoded accents with `useClubTheme()` without changing data flow.
 */
export function ClubThemeProvider({
  primary,
  children,
}: {
  primary?: string | null;
  children: ReactNode;
}) {
  const theme = useMemo(() => createClubTheme(primary), [primary]);
  return <ClubThemeContext.Provider value={theme}>{children}</ClubThemeContext.Provider>;
}

export function useClubTheme(): ClubTheme {
  return useContext(ClubThemeContext);
}

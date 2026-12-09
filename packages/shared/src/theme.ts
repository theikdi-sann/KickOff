/**
 * KickOff brand tokens — the single source of truth for brand colour.
 *
 * Re-skinning the product should only require editing the hex values below:
 * the mobile app reads these through `apps/mobile/src/lib/theme.ts`, and the
 * admin console receives them as CSS custom properties from
 * `apps/admin/src/app/layout.tsx`.
 *
 * Keep `brandCssVariables` in sync with the keys referenced by
 * `apps/admin/src/app/globals.css`.
 */
export const brand = {
  /**
   * Black — the primary action, active navigation and crest base. White text
   * on it clears 21:1; gold clears 13:1, so both survive on the same surface.
   */
  primary: '#000000',
  /** Royal blue — links, secondary actions, crest highlight and focus. */
  primaryBright: '#184794',
  /** Deep navy — gradient anchor, icons on light, pressed states. */
  primaryDark: '#0B1B33',
  /** Ink navy — the deepest surface and full-bleed overlays. */
  primaryDeep: '#07101F',
  /** Warm gold — highlights, badges, active tab on dark, hero accents. */
  accent: '#FFCA6F',
  /** Amber ink — gold-family text and icons on light surfaces. */
  accentDeep: '#8A5A00',
  /** Pale gold — borders, reserved states and soft highlights. */
  accentSoft: '#F6D79A',
  /** Gold ink — text on a soft-gold chip (7.2:1). */
  goldInk: '#6B4A00',
  /** Neutrals. */
  ink: '#0A0F1A',
  inkMuted: '#475569',
  muted: '#5B6779',
  /** Legacy key name: the muted caption tone, now blue-grey. */
  mutedGreen: '#56637A',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F5F9',
  card: '#FFFFFF',
  border: '#E2E8F0',
  /** App chrome. */
  appBackground: '#F1F5F9',
  line: '#E2E8F0',
  /**
   * Soft chip surface. The key is legacy (it predates the blue palette); it
   * backs positive/info chips with dark text, so it is a pale blue tint rather
   * than a green one.
   */
  softGreen: '#E8EFFB',
  softGold: '#FFF1D9',
  shadow: '#0A1628',
  /** Night / dark surfaces — navy-black, so gold reads as the only warm note. */
  night: '#070C17',
  nightMid: '#0E1A33',
  nightCard: '#141F38',
  nightBorder: '#26324D',
  nightText: '#F8FAFC',
  nightMuted: '#A9B6CC',
  /** Status colours — semantic, not brand. */
  danger: '#DC2626',
  warning: '#B45309',
} as const;

/**
 * Status tones — the one language for badges, pills and alerts.
 *
 * Both products draw these: the console maps each tone to its Tailwind recipe
 * in `apps/admin/src/components/ui.tsx`, and the app reads the hex values
 * directly through `apps/mobile/src/lib/theme.ts`. Every light pair clears
 * 4.5:1 on its own surface, which is what the 9–10 px bold uppercase chips
 * need. `dark` is the on-navy variant.
 */
export const status = {
  green: { bg: '#ECFDF5', fg: '#047857', border: '#A7F3D0' },
  gold: { bg: '#FFFBEB', fg: '#B45309', border: '#FDE68A' },
  red: { bg: '#FEF2F2', fg: '#B91C1C', border: '#FECACA' },
  muted: { bg: '#F1F5F9', fg: '#475569', border: '#E2E8F0' },
  blue: { bg: '#F0F9FF', fg: '#0369A1', border: '#BAE6FD' },
  dark: { bg: 'rgba(255,255,255,0.10)', fg: '#FFFFFF', border: 'rgba(255,255,255,0.15)' },
} as const;

/** A status tone's name. */
export type StatusTone = keyof typeof status;

/** Backwards-compatible alias: prefer `brand` in new code. */
export const palette = brand;

/**
 * CSS custom properties consumed by the admin console. Applied to `<html>` so
 * Tailwind's `@theme inline` mappings can resolve them everywhere.
 */
export const brandCssVariables = {
  '--brand-primary': brand.primary,
  '--brand-primary-bright': brand.primaryBright,
  '--brand-primary-dark': brand.primaryDark,
  '--brand-primary-deep': brand.primaryDeep,
  '--brand-accent': brand.accent,
  '--brand-accent-deep': brand.accentDeep,
  '--brand-accent-soft': brand.accentSoft,
  '--brand-gold-ink': brand.goldInk,
  '--brand-ink': brand.ink,
  '--brand-ink-muted': brand.inkMuted,
  '--brand-muted': brand.muted,
  '--brand-muted-green': brand.mutedGreen,
  '--brand-surface': brand.surface,
  '--brand-surface-alt': brand.surfaceAlt,
  '--brand-card': brand.card,
  '--brand-border': brand.border,
  '--brand-app-background': brand.appBackground,
  '--brand-line': brand.line,
  '--brand-soft-green': brand.softGreen,
  '--brand-soft-gold': brand.softGold,
  '--brand-shadow': brand.shadow,
  '--brand-night': brand.night,
  '--brand-night-mid': brand.nightMid,
  '--brand-night-card': brand.nightCard,
  '--brand-night-border': brand.nightBorder,
  '--brand-night-text': brand.nightText,
  '--brand-night-muted': brand.nightMuted,
  '--brand-danger': brand.danger,
  '--brand-warning': brand.warning,
} as const;

export const typography = {
  display: 'BarlowCondensed_700Bold',
  displayMedium: 'BarlowCondensed_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodyBold: 'Inter_700Bold',
} as const;

// ============================================================================
// DESIGN TOKENS AND PER-CLUB THEME
// ============================================================================
// The product has two layers:
//
//   1. neutral surfaces and typography shared by every screen
//   2. one accent colour owned by the club (from the database)
//
// `createClubTheme` derives the hover/soft/gradient shades and picks readable
// text, so callers only ever pass a single hex value.

export const designTokens = {
  canvas: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  ink: '#0F172A',
  inkSoft: '#475569',
  muted: '#64748B',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  sidebar: '#0F172A',
  sidebarAlt: '#151E32',
  sidebarText: '#CBD5E1',
  sidebarMuted: '#94A3B8',
  success: '#047857',
  warning: '#B45309',
  danger: '#B91C1C',
  info: '#0369A1',
} as const;

/** Used when a club has no colour or the stored value is invalid. */
export const DEFAULT_CLUB_PRIMARY = '#0B6B3A';

export interface ClubTheme {
  primary: string;
  primaryStrong: string;
  primaryDeep: string;
  primaryBright: string;
  primarySoft: string;
  primaryTint: string;
  onPrimary: '#FFFFFF' | '#0F172A';
  ring: string;
  gradientFrom: string;
  gradientTo: string;
}

/** Accepts `#abc`, `#aabbcc`, or a bare hex string. */
export function normalizeHexColor(input: string | null | undefined): string | null {
  if (!input) return null;

  let value = input.trim();
  if (!value.startsWith('#')) value = `#${value}`;

  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    value = `#${value
      .slice(1)
      .split('')
      .map((char) => `${char}${char}`)
      .join('')}`;
  }

  return /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : null;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(red: number, green: number, blue: number): string {
  const toHex = (value: number) =>
    Math.min(255, Math.max(0, Math.round(value))).toString(16).padStart(2, '0');
  return `#${toHex(red)}${toHex(green)}${toHex(blue)}`.toUpperCase();
}

/** Mixes `base` toward `target`; amount is clamped to 0..1. */
export function mixHex(base: string, target: string, amount: number): string {
  const from = normalizeHexColor(base) ?? DEFAULT_CLUB_PRIMARY;
  const to = normalizeHexColor(target) ?? '#000000';
  const weight = Math.min(1, Math.max(0, amount));

  const [fromR, fromG, fromB] = hexToRgb(from);
  const [toR, toG, toB] = hexToRgb(to);

  return rgbToHex(
    fromR + (toR - fromR) * weight,
    fromG + (toG - fromG) * weight,
    fromB + (toB - fromB) * weight,
  );
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(input: string): number {
  const hex = normalizeHexColor(input) ?? DEFAULT_CLUB_PRIMARY;
  const [red, green, blue] = hexToRgb(hex);
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

export function contrastRatio(first: string, second: string): number {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  const light = Math.max(firstLuminance, secondLuminance);
  const dark = Math.min(firstLuminance, secondLuminance);
  return (light + 0.05) / (dark + 0.05);
}

export function withAlpha(input: string, alpha: number): string {
  const hex = normalizeHexColor(input) ?? DEFAULT_CLUB_PRIMARY;
  const [red, green, blue] = hexToRgb(hex);
  return `rgba(${red}, ${green}, ${blue}, ${Math.min(1, Math.max(0, alpha))})`;
}

/** Picks white or ink for the highest contrast on the club colour. */
export function readableInkOn(background: string): '#FFFFFF' | '#0F172A' {
  const white = contrastRatio('#FFFFFF', background);
  const ink = contrastRatio(designTokens.ink, background);
  return white >= ink ? '#FFFFFF' : '#0F172A';
}

export function createClubTheme(primaryInput?: string | null): ClubTheme {
  const primary = normalizeHexColor(primaryInput) ?? DEFAULT_CLUB_PRIMARY;

  return {
    primary,
    primaryStrong: mixHex(primary, '#000000', 0.18),
    primaryDeep: mixHex(primary, '#000000', 0.36),
    primaryBright: mixHex(primary, '#FFFFFF', 0.16),
    primarySoft: mixHex(primary, '#FFFFFF', 0.88),
    primaryTint: mixHex(primary, '#FFFFFF', 0.94),
    onPrimary: readableInkOn(primary),
    ring: withAlpha(primary, 0.28),
    gradientFrom: mixHex(primary, '#FFFFFF', 0.08),
    gradientTo: mixHex(primary, '#000000', 0.42),
  };
}

/** Platform-wide accent, used where no club is selected. */
export const platformTheme = createClubTheme('#059669');

/**
 * CSS custom properties for the admin console. Applied on a club layout
 * wrapper, so every Tailwind `pitch` utility inside inherits the club colour.
 */
export function clubCssVariables(theme: ClubTheme): Record<string, string> {
  return {
    '--brand-primary': theme.primary,
    '--brand-primary-bright': theme.primaryBright,
    '--brand-primary-dark': theme.primaryStrong,
    '--brand-primary-deep': theme.primaryDeep,
    '--brand-soft-green': theme.primarySoft,
    '--brand-on-primary': theme.onPrimary,
    '--brand-club-ring': theme.ring,
  };
}

export function clubCssVariablesFor(primaryInput?: string | null): Record<string, string> {
  return clubCssVariables(createClubTheme(primaryInput));
}


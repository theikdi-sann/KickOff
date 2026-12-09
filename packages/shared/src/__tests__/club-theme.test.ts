import { describe, expect, it } from 'vitest';

import {
  clubCssVariables,
  clubCssVariablesFor,
  contrastRatio,
  createClubTheme,
  DEFAULT_CLUB_PRIMARY,
  mixHex,
  normalizeHexColor,
  readableInkOn,
} from '../theme';

describe('club theme', () => {
  it('normalises three- and six-digit hex values', () => {
    expect(normalizeHexColor('#0b6b3a')).toBe('#0B6B3A');
    expect(normalizeHexColor('0B6B3A')).toBe('#0B6B3A');
    expect(normalizeHexColor('#abc')).toBe('#AABBCC');
    expect(normalizeHexColor('not-a-colour')).toBeNull();
    expect(normalizeHexColor(null)).toBeNull();
  });

  it('falls back to the default colour for invalid input', () => {
    expect(createClubTheme('nope').primary).toBe(DEFAULT_CLUB_PRIMARY);
    expect(createClubTheme(undefined).primary).toBe(DEFAULT_CLUB_PRIMARY);
  });

  it('derives distinct hover, deep and soft shades', () => {
    const theme = createClubTheme('#0B6B3A');
    expect(theme.primaryStrong).not.toBe(theme.primary);
    expect(theme.primaryDeep).not.toBe(theme.primaryStrong);
    expect(theme.primarySoft).not.toBe(theme.primary);
    expect(theme.primaryTint).not.toBe(theme.primarySoft);
  });

  it('picks readable text for dark and light club colours', () => {
    expect(readableInkOn('#0B6B3A')).toBe('#FFFFFF');
    expect(readableInkOn('#FFE066')).toBe('#0F172A');

    for (const colour of ['#0B6B3A', '#CE1D24', '#F58220', '#FFE066', '#1D4ED8']) {
      const theme = createClubTheme(colour);
      const ratio = contrastRatio(theme.onPrimary, theme.primary);
      expect(ratio, `${colour}: ${theme.onPrimary} on ${theme.primary}`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('mixes deterministically', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixHex('#FFFFFF', '#000000', 0)).toBe('#FFFFFF');
  });

  it('exports the admin CSS bridge', () => {
    const theme = createClubTheme('#CE1D24');
    const vars = clubCssVariables(theme);
    expect(vars['--brand-primary']).toBe('#CE1D24');
    expect(vars['--brand-on-primary']).toBe(theme.onPrimary);
    expect(vars['--brand-club-ring']).toBe(theme.ring);
    expect(clubCssVariablesFor('#CE1D24')).toEqual(vars);
  });
});

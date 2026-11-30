import { CLUB_TIMEZONE } from './constants';

/**
 * What a club's display needs: its locale (how a month is spelled) and its
 * time zone (where 18:00 lives). The defaults are the product's platform
 * constants — a *default*, not the truth: the app passes the club's
 * values once it knows them.
 */
export interface DisplayOptions {
  locale?: string;
  timezone?: string;
}

const DEFAULT_LOCALE = 'en-GB';

function display(opts?: DisplayOptions): { locale: string; timezone: string } {
  return { locale: opts?.locale ?? DEFAULT_LOCALE, timezone: opts?.timezone ?? CLUB_TIMEZONE };
}

/* ------------------------------------------------------------------ */
/* Money                                                               */
/* ------------------------------------------------------------------ */

/** An ISO-4217 code: exactly three ASCII letters. */
const ISO_4217_CODE = /^[A-Za-z]{3}$/;

/**
 * Display symbols for the currencies the product ships with; the ISO code
 * (with the space it needs) when a currency has no symbol here.
 */
const CURRENCY_SYMBOLS: Readonly<Record<string, string>> = {
  THB: '฿',
  JPY: '¥',
  USD: '$',
  EUR: '€',
};

/** e.g. "THB" → "฿", "XYZ" → "XYZ " (the code, with the space it needs). */
export function currencySymbol(currency: string): string {
  if (typeof currency !== 'string' || !ISO_4217_CODE.test(currency)) {
    throw new RangeError('currencySymbol expects a three-letter ISO-4217 code');
  }
  const code = currency.toUpperCase();
  return CURRENCY_SYMBOLS[code] ?? `${code} `;
}

/**
 * Formats a major-unit amount for any currency — the one money formatter.
 *
 * Amounts arrive as major units (`decimal(10,2)` in the database), so no
 * minor-unit scale lives on the client: 1500 THB → "฿1,500",
 * 1550.5 THB → "฿1,550.50". Whole amounts keep the house style (no ".00").
 *
 * @param amount major-unit amount (e.g. baht, not satang)
 * @param currency ISO-4217 code
 * @param locale display locale (defaults to the product's `en-GB`)
 */
export function formatMoney(amount: number, currency: string, locale = DEFAULT_LOCALE): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError('formatMoney expects a finite amount');
  }
  currencySymbol(currency); // validates the code before formatting
  const whole = amount % 1 === 0;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currencySymbol(currency)}${formatted}`;
}

/** Formats THB in major units, e.g. 1500 → "฿1,500". One formatter — this delegates. */
export function formatTHB(amount: number): string {
  return formatMoney(amount, 'THB');
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

/** e.g. "Sat 14 Nov" in the club's time zone (Bangkok by default). */
export function formatMatchDate(iso: string, opts?: DisplayOptions): string {
  const { locale, timezone } = display(opts);
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: timezone,
  }).format(new Date(iso));
}

/** e.g. "18:00" in the club's time zone (24-hour). */
export function formatMatchTime(iso: string, opts?: DisplayOptions): string {
  const { locale, timezone } = display(opts);
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: timezone,
  }).format(new Date(iso));
}

/** e.g. "Saturday 14 November 2026" in the club's time zone. */
export function formatFullDate(iso: string, opts?: DisplayOptions): string {
  const { locale, timezone } = display(opts);
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: timezone,
  }).format(new Date(iso));
}

/** e.g. "14 Nov 2026" in the club's time zone. */
export function formatShortDate(iso: string, opts?: DisplayOptions): string {
  const { locale, timezone } = display(opts);
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: timezone,
  }).format(new Date(iso));
}

/** "Sat 14 Nov · 18:00–20:00" (or a single time when `endIso` is omitted). */
export function formatMatchDateTimeRange(
  startIso: string,
  endIso?: string,
  opts?: DisplayOptions,
): string {
  const date = formatMatchDate(startIso, opts);
  const start = formatMatchTime(startIso, opts);
  const range = endIso ? `${start}–${formatMatchTime(endIso, opts)}` : start;
  return `${date} · ${range}`;
}

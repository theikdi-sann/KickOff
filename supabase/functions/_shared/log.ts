// deno-lint-ignore-file no-console
/**
 * Minimal Edge Function logger.
 *
 * `no-console` is enabled for the functions bundle, so `console` is confined to
 * this module. Callers import `log` instead of touching the global directly.
 */
export const log = {
  info: (...args: unknown[]) => console.log(...args),
  warn: (...args: unknown[]) => console.warn(...args),
  error: (...args: unknown[]) => console.error(...args),
};

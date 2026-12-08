/** Whole cents. Every amount in the app is an integer number of cents. */
export type Cents = number

export type Locale = 'en' | 'es'

/** Common two-decimal currencies. Currencies without cents are left out so the penny rule stays exact. */
export const CURRENCIES = [
  'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'MXN', 'BRL', 'ARS',
  'COP', 'PEN', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'INR', 'ZAR',
] as const
export type Currency = (typeof CURRENCIES)[number]

/** 999,999,999.99, the largest amount accepted. */
export const MAX_AMOUNT: Cents = 99_999_999_999

/** `at` is the index of the offending entry (sharer, payer, receipt line) when there is one. */
export type Result<T, E extends string> = { ok: true; value: T } | { ok: false; error: E; at?: number }

export const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value })
export const fail = <E extends string>(error: E, at?: number): { ok: false; error: E; at?: number } =>
  at === undefined ? { ok: false, error } : { ok: false, error, at }

/** An amount of money above zero and at most MAX_AMOUNT. */
export const isAmount = (value: number): boolean => Number.isSafeInteger(value) && value > 0 && value <= MAX_AMOUNT

/**
 * What a typed number means, and the integer it is parsed to:
 * amount = cents, rate = millionths, percent = hundredths of a percent, parts = whole parts.
 */
export type NumberKind = 'amount' | 'rate' | 'percent' | 'parts'
export type NumberError = 'empty' | 'invalid' | 'zero' | 'negative' | 'too-many-decimals' | 'too-large'

const DECIMALS: Record<NumberKind, number> = { amount: 2, rate: 6, percent: 2, parts: 0 }
const PATTERN: Record<Locale, RegExp> = {
  en: /^(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d+))?$/,
  es: /^(\d{1,3}(?:\.\d{3})+|\d*)(?:,(\d+))?$/,
}

/**
 * Parses typed text (English `1,234.56` or Spanish `1.234,56`, thousands separators optional)
 * into a positive integer in the kind's unit. At most 9 whole digits; percent at most 100.
 */
export function parseNumber(text: string, kind: NumberKind, locale: Locale): Result<number, NumberError> {
  let s = text.trim()
  if (!s) return fail('empty')
  const negative = s.startsWith('-')
  if (negative) s = s.slice(1)
  const match = PATTERN[locale].exec(s)
  if (!match || (!match[1] && !match[2])) return fail('invalid')
  const whole = match[1].replace(/\D/g, '').replace(/^0+/, '')
  const fraction = match[2] ?? ''
  const decimals = DECIMALS[kind]
  if (fraction.length > decimals) return fail('too-many-decimals')
  const value = Number(whole || '0') * 10 ** decimals + Number(fraction.padEnd(decimals, '0') || '0')
  if (value === 0) return fail('zero')
  if (negative) return fail('negative')
  if (whole.length > 9 || (kind === 'percent' && value > 100_00)) return fail('too-large')
  return ok(value)
}

const LOCALE_TAG: Record<Locale, string> = { en: 'en-US', es: 'es-ES' }

/**
 * The inverse of `parseNumber`: a positive integer in the kind's unit as text the user could type,
 * e.g. 123456 cents as `1,234.56` (en) or `1.234,56` (es). Amounts keep two decimals; other kinds drop trailing zeros.
 */
export function formatNumber(value: number, kind: NumberKind, locale: Locale): string {
  const decimals = DECIMALS[kind]
  const scale = 10 ** decimals
  // Integer maths, so a rate like 1.000001 never picks up floating-point noise.
  const whole = new Intl.NumberFormat(LOCALE_TAG[locale], { useGrouping: 'always' }).format(Math.floor(value / scale))
  const fraction = decimals === 0 ? '' : String(value % scale).padStart(decimals, '0')
  const shown = kind === 'amount' ? fraction : fraction.replace(/0+$/, '')
  return shown ? `${whole}${locale === 'es' ? ',' : '.'}${shown}` : whole
}

/** Formats cents with the currency, e.g. `$1,234.56` (en) or `1.234,56 €` (es). */
export function formatAmount(cents: Cents, currency: Currency, locale: Locale): string {
  // Two decimals forced: ICU shows some listed currencies (COP) without cents.
  // cents / 100 is exact enough: well within 2^53, so it always rounds back to the same two decimals.
  return new Intl.NumberFormat(LOCALE_TAG[locale], {
    style: 'currency',
    currency,
    useGrouping: 'always',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
}

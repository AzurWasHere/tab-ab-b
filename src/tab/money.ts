import { compareNames, type Person, type Result } from './model.ts'

/** 1,000,000.00 per expense. */
export const MAX_CENTS = 100_000_000

export type Share = { person: Person; cents: number }

export function isValidCents(cents: unknown): cents is number {
  return Number.isSafeInteger(cents) && (cents as number) > 0 && (cents as number) <= MAX_CENTS
}

/** Parses "12", "12.5", ".5" etc. into integer cents by reading the digits, never via floats. */
export function parseAmount(text: string): Result<number> {
  const s = text.trim()
  if (s === '') return { ok: false, error: 'Enter an amount.' }
  if (s.startsWith('-')) return { ok: false, error: 'Amount must be more than zero.' }
  if (/^\d*\.\d{3,}$/.test(s)) {
    return { ok: false, error: 'Amount can have at most two digits after the dot.' }
  }
  const match = /^(\d*)(?:\.(\d{1,2}))?$/.exec(s)
  if (!match || (match[1] === '' && match[2] === undefined)) {
    return {
      ok: false,
      error: 'Enter the amount as a number, like 12.50, with no letters, commas or symbols.',
    }
  }
  const whole = match[1].replace(/^0+/, '')
  if (whole.length > 7) return { ok: false, error: tooLarge() }
  const cents = Number(whole || '0') * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (cents === 0) return { ok: false, error: 'Amount must be more than zero.' }
  if (cents > MAX_CENTS) return { ok: false, error: tooLarge() }
  return { ok: true, value: cents }
}

function tooLarge(): string {
  return `Amount can't be more than ${formatCents(MAX_CENTS)}.`
}

/** 123450 -> "1234.50", -5 -> "-0.05". No currency symbol, no separators. */
export function formatCents(cents: number): string {
  const abs = Math.abs(cents)
  const units = (abs - (abs % 100)) / 100
  return `${cents < 0 ? '-' : ''}${units}.${String(abs % 100).padStart(2, '0')}`
}

/**
 * Splits evenly; the leftover cents go one each to the first sharers by name
 * (case-insensitive). Returns shares in that alphabetical order.
 */
export function splitExpense(amountCents: number, sharers: Person[]): Share[] {
  const n = sharers.length
  if (n === 0) return []
  const base = (amountCents - (amountCents % n)) / n
  const extra = amountCents % n
  return [...sharers]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((person, i) => ({ person, cents: base + (i < extra ? 1 : 0) }))
}

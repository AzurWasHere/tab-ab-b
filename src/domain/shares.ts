import { MAX_AMOUNT, fail, isAmount, ok, type Cents, type Result } from './money'

export interface Person {
  id: string
  name: string
}

/** One person's part of an amount: what they owe as a sharer, or what they paid as a payer. */
export interface Share {
  person: Person
  amount: Cents
}

const collator = new Intl.Collator('en', { sensitivity: 'accent' })

/** Alphabetical order: names compared ignoring capitals, ties by id. */
export function compareByName(a: Person, b: Person): number {
  return collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/**
 * The penny rule. Each exact share is numerator / scale; fractions of a cent are dropped and the
 * leftover cents go one each, in alphabetical order, to the people whose exact share is above zero.
 */
function pennyRule(total: bigint, exact: { person: Person; numerator: bigint }[], scale: bigint): Share[] {
  const cents = exact.map((e) => e.numerator / scale)
  const leftover = total - cents.reduce((a, b) => a + b, 0n)
  const order = exact
    .map((_, i) => i)
    .filter((i) => exact[i].numerator > 0n)
    .sort((i, j) => compareByName(exact[i].person, exact[j].person))
  if (leftover < 0n || leftover > BigInt(order.length)) throw new Error(`Penny rule: leftover ${leftover} out of range`)
  for (const i of order.slice(0, Number(leftover))) cents[i] += 1n
  return exact.map((e, i) => ({ person: e.person, amount: Number(cents[i]) }))
}

/** Shares `total` in proportion to whole-number weights (not all zero), with the penny rule. */
function proportional(total: Cents, weights: { person: Person; weight: number }[]): Share[] {
  const scale = weights.reduce((sum, w) => sum + BigInt(w.weight), 0n)
  const exact = weights.map((w) => ({ person: w.person, numerator: BigInt(total) * BigInt(w.weight) }))
  return pennyRule(BigInt(total), exact, scale)
}

const hasDuplicate = (people: Person[]): boolean => new Set(people.map((p) => p.id)).size !== people.length
const sum = (values: number[]): number => values.reduce((a, b) => a + b, 0)

/**
 * How an amount is shared. `value` is cents for exact, hundredths of a percent for percent
 * (100% = 10000), and whole parts for parts.
 */
export type Split =
  | { kind: 'even'; people: Person[] }
  | { kind: 'exact' | 'percent' | 'parts'; values: { person: Person; value: number }[] }

export type SplitError = 'invalid-amount' | 'no-people' | 'duplicate-person' | 'invalid-value' | 'sum-mismatch'

const VALID: Record<Exclude<Split['kind'], 'even'>, (value: number) => boolean> = {
  exact: (v) => Number.isSafeInteger(v) && v >= 0 && v <= MAX_AMOUNT,
  percent: (v) => Number.isSafeInteger(v) && v > 0 && v <= 100_00,
  parts: (v) => Number.isSafeInteger(v) && v >= 1,
}

/**
 * Shares an amount between people. Exact amounts must add up to the amount (a person given 0 is
 * dropped); percentages must add up to exactly 100. Even, percent and parts use the penny rule.
 * Shares come back in the order the people were given.
 */
export function splitAmount(amount: Cents, split: Split): Result<Share[], SplitError> {
  if (!isAmount(amount)) return fail('invalid-amount')
  const values = split.kind === 'even' ? split.people.map((person) => ({ person, value: 1 })) : split.values
  if (values.length === 0) return fail('no-people')
  if (hasDuplicate(values.map((v) => v.person))) return fail('duplicate-person')
  if (split.kind !== 'even') {
    const bad = values.findIndex((v) => !VALID[split.kind](v.value))
    if (bad >= 0) return fail('invalid-value', bad)
  }
  if (split.kind === 'exact') {
    const kept = values.filter((v) => v.value > 0)
    if (sum(kept.map((v) => v.value)) !== amount) return fail('sum-mismatch')
    return ok(kept.map((v) => ({ person: v.person, amount: v.value })))
  }
  if (split.kind === 'percent' && sum(values.map((v) => v.value)) !== 100_00) return fail('sum-mismatch')
  return ok(proportional(amount, values.map((v) => ({ person: v.person, weight: v.value }))))
}

/** Payers' amounts must add up to the expense amount exactly; a payer given 0 is dropped. */
export function checkPayers(amount: Cents, payers: Share[]): Result<Share[], SplitError> {
  return splitAmount(amount, { kind: 'exact', values: payers.map((p) => ({ person: p.person, value: p.amount })) })
}

export interface ReceiptLine {
  name: string
  price: Cents
  sharers: Person[]
}

export interface Receipt {
  lines: ReceiptLine[]
  tax: Cents
  tip: Cents
}

export type ReceiptError =
  | 'no-lines'
  | 'missing-name'
  | 'invalid-price'
  | 'no-people'
  | 'duplicate-person'
  | 'invalid-tax'
  | 'invalid-tip'
  | 'too-large'

const isCentsOrZero = (value: number): boolean => value === 0 || isAmount(value)

/**
 * Each line is split evenly between its sharers; tax and tip are each shared in proportion
 * to each person's line total. All use the penny rule. amount = lines + tax + tip.
 * Line errors carry the line index in `at`.
 */
export function splitReceipt(receipt: Receipt): Result<{ amount: Cents; shares: Share[] }, ReceiptError> {
  const { lines, tax, tip } = receipt
  if (lines.length === 0) return fail('no-lines')
  const totals = new Map<string, Share>()
  for (const [i, line] of lines.entries()) {
    if (!line.name.trim()) return fail('missing-name', i)
    if (!isAmount(line.price)) return fail('invalid-price', i)
    if (line.sharers.length === 0) return fail('no-people', i)
    if (hasDuplicate(line.sharers)) return fail('duplicate-person', i)
    for (const share of proportional(line.price, line.sharers.map((person) => ({ person, weight: 1 })))) {
      const total = totals.get(share.person.id)
      if (total) total.amount += share.amount
      else totals.set(share.person.id, { ...share })
    }
  }
  if (!isCentsOrZero(tax)) return fail('invalid-tax')
  if (!isCentsOrZero(tip)) return fail('invalid-tip')
  const people = [...totals.values()]
  const amount = sum(people.map((s) => s.amount)) + tax + tip
  if (amount > MAX_AMOUNT) return fail('too-large')
  const weights = people.map((s) => ({ person: s.person, weight: s.amount }))
  // Separate passes, not one pooled pot: pooling can move a leftover cent to someone else.
  const taxShares = proportional(tax, weights)
  const tipShares = proportional(tip, weights)
  return ok({
    amount,
    shares: people.map((s, i) => ({ person: s.person, amount: s.amount + taxShares[i].amount + tipShares[i].amount })),
  })
}

/** An exchange rate in millionths: 1 unit of the expense currency = rate / 1,000,000 units of the home currency. */
export type Rate = number
export type ConvertError = 'invalid-amount' | 'invalid-rate' | 'too-large'

const MILLION = 1_000_000n

/** Converts an amount to the home currency, rounded half up to the cent. */
export function convertAmount(amount: Cents, rate: Rate): Result<Cents, ConvertError> {
  if (!isCentsOrZero(amount)) return fail('invalid-amount')
  if (!Number.isSafeInteger(rate) || rate <= 0) return fail('invalid-rate')
  const converted = Number((BigInt(amount) * BigInt(rate) + MILLION / 2n) / MILLION)
  return converted > MAX_AMOUNT ? fail('too-large') : ok(converted)
}

/**
 * Converts shares (or payers) to the home currency so they add up to the converted total:
 * each share converted with fractions of a cent dropped, leftover cents by the penny rule.
 */
export function convertShares(shares: Share[], rate: Rate): Result<Share[], ConvertError> {
  const bad = shares.findIndex((s) => !isCentsOrZero(s.amount))
  if (bad >= 0) return fail('invalid-amount', bad)
  const total = convertAmount(sum(shares.map((s) => s.amount)), rate)
  if (!total.ok) return total
  const exact = shares.map((s) => ({ person: s.person, numerator: BigInt(s.amount) * BigInt(rate) }))
  return ok(pennyRule(BigInt(total.value), exact, MILLION))
}

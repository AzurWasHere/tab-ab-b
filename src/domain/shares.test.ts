import { describe, expect, it } from 'vitest'
import { MAX_AMOUNT } from './money'
import {
  checkPayers,
  compareByName,
  convertAmount,
  convertShares,
  splitAmount,
  splitReceipt,
  type Person,
  type Share,
} from './shares'

const zoe: Person = { id: 'p1', name: 'Zoe' }
const amy: Person = { id: 'p2', name: 'amy' }
const bob: Person = { id: 'p3', name: 'Bob' }

/** Shares as `name: cents`, for readable expectations. */
const byName = (shares: Share[]) => Object.fromEntries(shares.map((s) => [s.person.name, s.amount]))
const value = <T>(result: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error}`)
  return result.value
}
const total = (shares: Share[]) => shares.reduce((sum, s) => sum + s.amount, 0)

describe('compareByName', () => {
  it('ignores capitals and breaks ties by id', () => {
    expect([zoe, bob, amy].sort(compareByName)).toEqual([amy, bob, zoe])
    const sam2 = { id: 'b', name: 'Sam' }
    const sam1 = { id: 'a', name: 'sam' }
    expect([sam2, sam1].sort(compareByName)).toEqual([sam1, sam2])
  })
})

describe('splitAmount: even', () => {
  it('hands leftover cents one each in alphabetical order', () => {
    expect(byName(value(splitAmount(100, { kind: 'even', people: [zoe, amy, bob] })))).toEqual({
      Zoe: 33,
      amy: 34,
      Bob: 33,
    })
    expect(byName(value(splitAmount(101, { kind: 'even', people: [zoe, amy, bob] })))).toEqual({
      Zoe: 33,
      amy: 34,
      Bob: 34,
    })
  })

  it('keeps the order the people were given', () => {
    const shares = value(splitAmount(100, { kind: 'even', people: [zoe, amy, bob] }))
    expect(shares.map((s) => s.person)).toEqual([zoe, amy, bob])
  })

  it('gives a tied name the leftover by id', () => {
    const later = { id: 'p9', name: 'Sam' }
    const earlier = { id: 'p1', name: 'SAM' }
    expect(value(splitAmount(1, { kind: 'even', people: [later, earlier] }))).toEqual([
      { person: later, amount: 0 },
      { person: earlier, amount: 1 },
    ])
  })

  it('is never off by a penny', () => {
    for (let people = 1; people <= 9; people++) {
      const sharers = Array.from({ length: people }, (_, i) => ({ id: `p${i}`, name: `n${i}` }))
      for (const amount of [1, 2, 7, 10, 99, 100, 1001, 33333, MAX_AMOUNT]) {
        const shares = value(splitAmount(amount, { kind: 'even', people: sharers }))
        expect(total(shares)).toBe(amount)
        for (const s of shares) expect(Math.abs(s.amount - amount / people)).toBeLessThan(1)
      }
    }
  })

  it('refuses bad amounts and sharers', () => {
    expect(splitAmount(0, { kind: 'even', people: [amy] })).toEqual({ ok: false, error: 'invalid-amount' })
    expect(splitAmount(-5, { kind: 'even', people: [amy] })).toEqual({ ok: false, error: 'invalid-amount' })
    expect(splitAmount(1.5, { kind: 'even', people: [amy] })).toEqual({ ok: false, error: 'invalid-amount' })
    expect(splitAmount(MAX_AMOUNT + 1, { kind: 'even', people: [amy] })).toEqual({
      ok: false,
      error: 'invalid-amount',
    })
    expect(splitAmount(100, { kind: 'even', people: [] })).toEqual({ ok: false, error: 'no-people' })
    expect(splitAmount(100, { kind: 'even', people: [amy, amy] })).toEqual({ ok: false, error: 'duplicate-person' })
  })
})

describe('splitAmount: exact', () => {
  it('uses the amounts given and drops a person given 0', () => {
    const values = [
      { person: zoe, value: 700 },
      { person: amy, value: 0 },
      { person: bob, value: 300 },
    ]
    expect(byName(value(splitAmount(1000, { kind: 'exact', values })))).toEqual({ Zoe: 700, Bob: 300 })
  })

  it('refuses amounts that do not add up, or bad values', () => {
    const split = (a: number, b: number) =>
      splitAmount(1000, {
        kind: 'exact',
        values: [
          { person: zoe, value: a },
          { person: amy, value: b },
        ],
      })
    expect(split(700, 299)).toEqual({ ok: false, error: 'sum-mismatch' })
    expect(split(700, 301)).toEqual({ ok: false, error: 'sum-mismatch' })
    expect(split(0, 0)).toEqual({ ok: false, error: 'sum-mismatch' })
    expect(split(1100, -100)).toEqual({ ok: false, error: 'invalid-value', at: 1 })
    expect(split(999.5, 0.5)).toEqual({ ok: false, error: 'invalid-value', at: 0 })
  })
})

describe('splitAmount: percent', () => {
  const split = (amount: number, ...percents: number[]) =>
    splitAmount(amount, {
      kind: 'percent',
      values: [zoe, amy, bob].slice(0, percents.length).map((person, i) => ({ person, value: percents[i] })),
    })

  it('shares by percent with the penny rule', () => {
    expect(byName(value(split(100, 3333, 3333, 3334)))).toEqual({ Zoe: 33, amy: 34, Bob: 33 })
    expect(byName(value(split(1000, 5000, 2500, 2500)))).toEqual({ Zoe: 500, amy: 250, Bob: 250 })
    expect(byName(value(split(999, 1050, 8950)))).toEqual({ Zoe: 104, amy: 895 })
  })

  it('refuses percents that are not above 0 and at most 100, or do not add up to exactly 100', () => {
    expect(split(100, 5000, 4999)).toEqual({ ok: false, error: 'sum-mismatch' })
    expect(split(100, 5000, 5001)).toEqual({ ok: false, error: 'sum-mismatch' })
    expect(split(100, 10000, 0)).toEqual({ ok: false, error: 'invalid-value', at: 1 })
    expect(split(100, 10001, -1)).toEqual({ ok: false, error: 'invalid-value', at: 0 })
    expect(split(100, 5000.5, 4999.5)).toEqual({ ok: false, error: 'invalid-value', at: 0 })
  })
})

describe('splitAmount: parts', () => {
  const split = (amount: number, ...parts: number[]) =>
    splitAmount(amount, {
      kind: 'parts',
      values: [zoe, amy, bob].slice(0, parts.length).map((person, i) => ({ person, value: parts[i] })),
    })

  it('shares by whole-number parts with the penny rule', () => {
    expect(byName(value(split(100, 1, 2)))).toEqual({ Zoe: 33, amy: 67 })
    expect(byName(value(split(100, 2, 1)))).toEqual({ Zoe: 66, amy: 34 })
    expect(byName(value(split(1000, 1, 1, 1)))).toEqual({ Zoe: 333, amy: 334, Bob: 333 })
    expect(byName(value(split(MAX_AMOUNT, 1_000_000_000, 1)))).toEqual({ Zoe: 99_999_999_899, amy: 100 })
  })

  it('refuses parts below 1 or not whole', () => {
    expect(split(100, 1, 0)).toEqual({ ok: false, error: 'invalid-value', at: 1 })
    expect(split(100, 1.5, 1)).toEqual({ ok: false, error: 'invalid-value', at: 0 })
  })
})

describe('checkPayers', () => {
  it('accepts payers adding up to the amount exactly', () => {
    const payers = [
      { person: amy, amount: 600 },
      { person: bob, amount: 400 },
    ]
    expect(value(checkPayers(1000, payers))).toEqual(payers)
  })

  it('refuses payers that do not add up', () => {
    expect(checkPayers(1000, [{ person: amy, amount: 999 }])).toEqual({ ok: false, error: 'sum-mismatch' })
    expect(checkPayers(1000, [])).toEqual({ ok: false, error: 'no-people' })
  })
})

describe('splitReceipt', () => {
  it('splits lines evenly and shares tax and tip separately in proportion to line totals', () => {
    const result = value(
      splitReceipt({
        lines: [
          { name: 'Pizza', price: 1000, sharers: [zoe, amy, bob] },
          { name: 'Wine', price: 2000, sharers: [zoe] },
        ],
        tax: 300,
        tip: 101,
      }),
    )
    // Line totals: Zoe 2333, amy 334, Bob 333 (3000).
    // Tax 300: 233.3, 33.4, 33.3 -> 233, 33, 33 + 1 leftover to amy.
    // Tip 101: 78.54…, 11.24…, 11.21… -> 78, 11, 11 + 1 leftover to amy.
    // Pooling 401 instead would give 311, 45, 45: Bob would wrongly get amy's tip cent.
    expect(result.amount).toBe(3401)
    expect(byName(result.shares)).toEqual({ Zoe: 2333 + 233 + 78, amy: 334 + 34 + 12, Bob: 333 + 33 + 11 })
    expect(total(result.shares)).toBe(result.amount)
  })

  it('allows zero tax and tip', () => {
    const result = value(splitReceipt({ lines: [{ name: 'Tea', price: 5, sharers: [amy, bob] }], tax: 0, tip: 0 }))
    expect(result).toEqual({ amount: 5, shares: [{ person: amy, amount: 3 }, { person: bob, amount: 2 }] })
  })

  it('gives no tax to someone whose line total is 0', () => {
    const result = value(splitReceipt({ lines: [{ name: 'Gum', price: 1, sharers: [zoe, amy] }], tax: 1, tip: 0 }))
    expect(byName(result.shares)).toEqual({ Zoe: 0, amy: 2 })
  })

  it('refuses bad receipts, naming the line', () => {
    const line = { name: 'Tea', price: 100, sharers: [amy] }
    expect(splitReceipt({ lines: [], tax: 0, tip: 0 })).toEqual({ ok: false, error: 'no-lines' })
    expect(splitReceipt({ lines: [line, { ...line, name: ' ' }], tax: 0, tip: 0 })).toEqual({
      ok: false,
      error: 'missing-name',
      at: 1,
    })
    expect(splitReceipt({ lines: [{ ...line, price: 0 }], tax: 0, tip: 0 })).toEqual({
      ok: false,
      error: 'invalid-price',
      at: 0,
    })
    expect(splitReceipt({ lines: [{ ...line, sharers: [] }], tax: 0, tip: 0 })).toEqual({
      ok: false,
      error: 'no-people',
      at: 0,
    })
    expect(splitReceipt({ lines: [{ ...line, sharers: [amy, amy] }], tax: 0, tip: 0 })).toEqual({
      ok: false,
      error: 'duplicate-person',
      at: 0,
    })
    expect(splitReceipt({ lines: [line], tax: -1, tip: 0 })).toEqual({ ok: false, error: 'invalid-tax' })
    expect(splitReceipt({ lines: [line], tax: 0, tip: 0.5 })).toEqual({ ok: false, error: 'invalid-tip' })
    expect(splitReceipt({ lines: [{ ...line, price: MAX_AMOUNT }], tax: 1, tip: 0 })).toEqual({
      ok: false,
      error: 'too-large',
    })
  })
})

describe('convertAmount', () => {
  it('converts with a rate in millionths, rounding half up to the cent', () => {
    expect(convertAmount(1000, 1_234_567)).toEqual({ ok: true, value: 1235 }) // 12.34567
    expect(convertAmount(1000, 1_234_499)).toEqual({ ok: true, value: 1234 }) // 12.34499
    expect(convertAmount(1, 500_000)).toEqual({ ok: true, value: 1 }) // 0.5 rounds up
    expect(convertAmount(1, 499_999)).toEqual({ ok: true, value: 0 })
    expect(convertAmount(10, 1_000_000)).toEqual({ ok: true, value: 10 })
  })

  it('has no floating-point drift', () => {
    // 1.15 * 100 in floating point is 114.99999999999999.
    expect(convertAmount(100, 1_150_000)).toEqual({ ok: true, value: 115 })
    expect(convertAmount(MAX_AMOUNT, 999_999)).toEqual({ ok: true, value: 99_999_899_999 }) // 99999899999.000001
  })

  it('refuses bad rates and results over the largest amount', () => {
    expect(convertAmount(100, 0)).toEqual({ ok: false, error: 'invalid-rate' })
    expect(convertAmount(100, -1)).toEqual({ ok: false, error: 'invalid-rate' })
    expect(convertAmount(100, 1.5)).toEqual({ ok: false, error: 'invalid-rate' })
    expect(convertAmount(-100, 1_000_000)).toEqual({ ok: false, error: 'invalid-amount' })
    expect(convertAmount(MAX_AMOUNT, 1_000_001)).toEqual({ ok: false, error: 'too-large' })
  })
})

describe('convertShares', () => {
  it('drops fractions and hands leftover cents alphabetically so shares add up to the converted total', () => {
    const shares = value(splitAmount(1000, { kind: 'even', people: [zoe, amy, bob] })) // Zoe 333, amy 334, Bob 333
    // At 1.5: 499.5, 501, 499.5 -> 499, 501, 499 = 1499; total 1500, leftover 1 to amy.
    expect(byName(value(convertShares(shares, 1_500_000)))).toEqual({ Zoe: 499, amy: 502, Bob: 499 })
  })

  it('hands several leftover cents one each in alphabetical order', () => {
    const shares = [
      { person: zoe, amount: 1 },
      { person: amy, amount: 1 },
      { person: bob, amount: 1 },
    ]
    // Each 0.7 -> 0; total 2.1 -> 2; leftover 2 to amy and Bob.
    expect(byName(value(convertShares(shares, 700_000)))).toEqual({ Zoe: 0, amy: 1, Bob: 1 })
  })

  it('converts payers the same way, matching the converted shares total', () => {
    const rate = 1_234_567
    const shares = value(splitAmount(10_001, { kind: 'parts', values: [{ person: zoe, value: 2 }, { person: amy, value: 1 }] }))
    const payers = value(checkPayers(10_001, [{ person: bob, amount: 5_000 }, { person: amy, amount: 5_001 }]))
    const expected = value(convertAmount(10_001, rate))
    expect(total(value(convertShares(shares, rate)))).toBe(expected)
    expect(total(value(convertShares(payers, rate)))).toBe(expected)
  })

  it('always adds up to the converted total', () => {
    const people = [zoe, amy, bob, { id: 'p4', name: 'dan' }]
    for (const rate of [1, 3, 999_999, 1_000_001, 1_234_567, 7_654_321, 123_456_789]) {
      for (const amount of [1, 3, 99, 1001, 777_777]) {
        const shares = value(splitAmount(amount, { kind: 'even', people }))
        expect(total(value(convertShares(shares, rate)))).toBe(value(convertAmount(amount, rate)))
      }
    }
  })

  it('refuses bad shares and rates', () => {
    expect(convertShares([{ person: amy, amount: -1 }], 1_000_000)).toEqual({
      ok: false,
      error: 'invalid-amount',
      at: 0,
    })
    expect(convertShares([{ person: amy, amount: 100 }], 0)).toEqual({ ok: false, error: 'invalid-rate' })
  })
})

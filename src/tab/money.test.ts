import { describe, expect, it } from 'vitest'
import { formatCents, parseAmount, splitExpense } from './index.ts'

describe('parseAmount', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12.50', 1250],
    ['.5', 50],
    ['0.01', 1],
    ['  7.25 ', 725],
    ['007', 700],
    ['1000000', 100_000_000],
    ['1000000.00', 100_000_000],
    ['0.29', 29], // 0.29 * 100 is 28.999... in floats
    ['1.15', 115],
  ])('accepts %j as %i cents', (text, cents) => {
    expect(parseAmount(text)).toEqual({ ok: true, value: cents })
  })

  it.each(['', '   ', '0', '0.00', '.0', '-5', '-0.01', 'abc', '12a', '1e3', '12.345', '1,000', '12.', '.', '+5', '$5', '1000000.01', '99999999', '123456789012345678901234567890'])(
    'rejects %j with a plain-words error',
    (text) => {
      const result = parseAmount(text)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error).toMatch(/^[A-Z].*\.$/)
    },
  )

  it('says why', () => {
    expect(parseAmount(' ')).toEqual({ ok: false, error: 'Enter an amount.' })
    expect(parseAmount('0.00')).toEqual({ ok: false, error: 'Amount must be more than zero.' })
    expect(parseAmount('-3')).toEqual({ ok: false, error: 'Amount must be more than zero.' })
    expect(parseAmount('12.345')).toEqual({
      ok: false,
      error: 'Amount can have at most two digits after the dot.',
    })
    expect(parseAmount('2000000')).toEqual({
      ok: false,
      error: "Amount can't be more than 1000000.00.",
    })
  })
})

describe('formatCents', () => {
  it.each([
    [123450, '1234.50'],
    [1, '0.01'],
    [0, '0.00'],
    [100_000_000, '1000000.00'],
    [-5, '-0.05'],
    [-1234, '-12.34'],
  ])('formats %i as %s', (cents, text) => {
    expect(formatCents(cents)).toBe(text)
  })
})

describe('splitExpense', () => {
  const zed = { id: 'z', name: 'Zed' }
  const amy = { id: 'a', name: 'amy' }
  const bob = { id: 'b', name: 'Bob' }

  it('gives leftover cents alphabetically, ignoring case and input order', () => {
    expect(splitExpense(1000, [zed, bob, amy])).toEqual([
      { person: amy, cents: 334 },
      { person: bob, cents: 333 },
      { person: zed, cents: 333 },
    ])
    expect(splitExpense(1001, [zed, bob, amy]).map((s) => s.cents)).toEqual([334, 334, 333])
  })

  it('splits evenly when there is no leftover', () => {
    expect(splitExpense(900, [zed, amy, bob]).map((s) => s.cents)).toEqual([300, 300, 300])
  })

  it('gives zero shares when the amount is smaller than the group', () => {
    expect(splitExpense(1, [zed, bob]).map((s) => [s.person.name, s.cents])).toEqual([
      ['Bob', 1],
      ['Zed', 0],
    ])
  })

  it('returns nothing for no sharers', () => {
    expect(splitExpense(500, [])).toEqual([])
  })
})

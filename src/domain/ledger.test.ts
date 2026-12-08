import { describe, expect, it } from 'vitest'
import {
  balances,
  checkExpensePeople,
  checkLeaveDate,
  checkRemovePerson,
  expenseInHome,
  settleUp,
  type Expense,
  type Member,
  type Payment,
} from './ledger'
import type { Person, Share } from './shares'

const zoe: Person = { id: 'p1', name: 'Zoe' }
const amy: Person = { id: 'p2', name: 'amy' }
const bob: Person = { id: 'p3', name: 'Bob' }
const cat: Person = { id: 'p4', name: 'Cat' }

const byName = (shares: Share[]) => Object.fromEntries(shares.map((s) => [s.person.name, s.amount]))
const value = <T>(result: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error}`)
  return result.value
}
const total = (shares: Share[]) => shares.reduce((sum, s) => sum + s.amount, 0)

const even = (amount: number, payer: Person, people: Person[], extra: Partial<Expense> = {}): Expense => ({
  date: '2024-01-10',
  amount,
  currency: 'USD',
  payers: [{ person: payer, amount }],
  split: { kind: 'even', people },
  ...extra,
})

describe('expenseInHome', () => {
  it('keeps home-currency expenses as they are', () => {
    const home = value(expenseInHome(even(1000, zoe, [zoe, amy, bob]), 'USD'))
    expect(home.amount).toBe(1000)
    expect(byName(home.payers)).toEqual({ Zoe: 1000 })
    expect(byName(home.shares)).toEqual({ Zoe: 333, amy: 334, Bob: 333 })
  })

  it('shares in the expense currency, then converts total, shares and payers', () => {
    // 10.00 EUR at 1.234567: total 12.35 (half up); shares 412/411/411 + 1 leftover cent to amy.
    const home = value(expenseInHome(even(1000, zoe, [zoe, amy, bob], { currency: 'EUR', rate: 1_234_567 }), 'USD'))
    expect(home.amount).toBe(1235)
    expect(byName(home.shares)).toEqual({ Zoe: 411, amy: 413, Bob: 411 })
    expect(byName(home.payers)).toEqual({ Zoe: 1235 })
  })

  it('converts several payers so they add up to the converted total', () => {
    const expense: Expense = {
      ...even(1001, zoe, [amy], { currency: 'EUR', rate: 1_500_000 }),
      payers: [
        { person: zoe, amount: 501 },
        { person: bob, amount: 500 },
      ],
    }
    const home = value(expenseInHome(expense, 'USD'))
    expect(home.amount).toBe(1502)
    expect(total(home.payers)).toBe(1502)
    // 751.5 and 750 drop to 751 and 750; the leftover cent goes to Bob first alphabetically.
    expect(byName(home.payers)).toEqual({ Zoe: 751, Bob: 751 })
  })

  it('shares receipts and checks their amount', () => {
    const receipt = { lines: [{ name: 'Pizza', price: 1000, sharers: [zoe, amy] }], tax: 100, tip: 0 }
    const expense: Expense = { ...even(1100, zoe, []), split: { kind: 'receipt', receipt } }
    expect(byName(value(expenseInHome(expense, 'USD')).shares)).toEqual({ Zoe: 550, amy: 550 })
    expect(expenseInHome({ ...expense, amount: 1000, payers: [{ person: zoe, amount: 1000 }] }, 'USD')).toMatchObject({
      ok: false,
      error: 'amount-mismatch',
    })
  })

  it('returns error codes', () => {
    expect(expenseInHome(even(1000, zoe, [zoe], { currency: 'EUR' }), 'USD')).toMatchObject({ error: 'missing-rate' })
    expect(expenseInHome(even(1000, zoe, [zoe], { currency: 'EUR', rate: 0 }), 'USD')).toMatchObject({
      error: 'invalid-rate',
    })
    expect(expenseInHome(even(1000, zoe, []), 'USD')).toMatchObject({ error: 'no-people' })
    expect(expenseInHome({ ...even(1000, zoe, [zoe]), payers: [{ person: zoe, amount: 999 }] }, 'USD')).toMatchObject({
      error: 'sum-mismatch',
    })
  })
})

describe('balances', () => {
  it('adds payers, subtracts shares and counts payments; positive is owed', () => {
    const expenses = [even(900, zoe, [zoe, amy, bob])]
    const payments: Payment[] = [{ from: amy, to: zoe, amount: 300, date: '2024-01-11' }]
    expect(byName(value(balances([zoe, amy, bob, cat], expenses, payments, 'USD')))).toEqual({
      Zoe: 300,
      amy: 0,
      Bob: -300,
      Cat: 0,
    })
  })

  it('always adds up to zero, foreign currencies included', () => {
    const people = [zoe, amy, bob, cat]
    const expenses: Expense[] = []
    for (let i = 1; i <= 40; i++) {
      const sharers = people.slice(0, 1 + (i % 4))
      const foreign = i % 3 === 0 ? { currency: 'EUR' as const, rate: 1_000_000 + i * 12_347 } : {}
      expenses.push(even(i * 97 + 1, people[i % 4], sharers, foreign))
    }
    const result = value(balances(people, expenses, [{ from: bob, to: cat, amount: 1234, date: '2024-02-01' }], 'USD'))
    expect(total(result)).toBe(0)
  })

  it('reports the index of a bad expense', () => {
    expect(balances([zoe], [even(100, zoe, [zoe]), even(100, zoe, [])], [], 'USD')).toMatchObject({
      ok: false,
      error: 'no-people',
      at: 1,
    })
  })
})

describe('settleUp', () => {
  it('has the largest debtor pay the largest creditor, ties alphabetically', () => {
    const a = { id: 'a', name: 'Ann' }
    const b = { id: 'b', name: 'ben' }
    const c = { id: 'c', name: 'Cy' }
    const d = { id: 'd', name: 'Di' }
    const transfers = settleUp([
      { person: b, amount: 500 },
      { person: a, amount: 500 },
      { person: c, amount: -700 },
      { person: d, amount: -300 },
    ])
    expect(transfers.map((t) => [t.from.name, t.to.name, t.amount])).toEqual([
      ['Cy', 'Ann', 500],
      ['Di', 'ben', 300],
      ['Cy', 'ben', 200],
    ])
  })

  it('breaks debtor ties alphabetically and returns nothing when even', () => {
    const transfers = settleUp([
      { person: zoe, amount: -500 },
      { person: bob, amount: -500 },
      { person: amy, amount: 1000 },
    ])
    expect(transfers.map((t) => [t.from.name, t.to.name, t.amount])).toEqual([
      ['Bob', 'amy', 500],
      ['Zoe', 'amy', 500],
    ])
    expect(settleUp([{ person: zoe, amount: 0 }])).toEqual([])
  })

  it('does not change the balances it is given', () => {
    const input = [
      { person: zoe, amount: -5 },
      { person: amy, amount: 5 },
    ]
    settleUp(input)
    expect(input[0].amount).toBe(-5)
  })
})

describe('people rules', () => {
  const left = (person: Person, date: string): Member => ({ ...person, left: date })

  it('refuses an expense dated after someone in it left, allowing the same day', () => {
    const members = [zoe, left(amy, '2024-01-10'), bob]
    expect(checkExpensePeople(even(100, zoe, [zoe, amy]), members)).toEqual({ ok: true, value: true })
    expect(checkExpensePeople(even(100, zoe, [zoe, amy], { date: '2024-01-11' }), members)).toEqual({
      ok: false,
      error: 'person-left',
      at: 1,
    })
    expect(checkExpensePeople(even(100, amy, [zoe], { date: '2024-01-11' }), members)).toMatchObject({ at: 1 })
    expect(checkExpensePeople(even(100, zoe, [zoe, bob], { date: '2024-01-11' }), members).ok).toBe(true)
  })

  it('looks inside receipt lines and other splits', () => {
    const members = [zoe, left(amy, '2024-01-01')]
    const receipt = { lines: [{ name: 'Tea', price: 100, sharers: [amy] }], tax: 0, tip: 0 }
    expect(checkExpensePeople({ ...even(100, zoe, []), split: { kind: 'receipt', receipt } }, members)).toMatchObject({
      error: 'person-left',
    })
    const parts: Expense = { ...even(100, zoe, []), split: { kind: 'parts', values: [{ person: amy, value: 1 }] } }
    expect(checkExpensePeople(parts, members)).toMatchObject({ error: 'person-left' })
  })

  it('refuses a leave date before an expense the person is in', () => {
    const expenses = [even(100, zoe, [zoe]), even(100, zoe, [zoe, amy], { date: '2024-02-01' })]
    expect(checkLeaveDate(amy, '2024-02-01', expenses)).toEqual({ ok: true, value: true })
    expect(checkLeaveDate(amy, '2024-01-31', expenses)).toEqual({ ok: false, error: 'in-later-expense', at: 1 })
    expect(checkLeaveDate(bob, '2024-01-01', expenses).ok).toBe(true)
    expect(checkLeaveDate(amy, '2024-02-30', expenses)).toMatchObject({ error: 'invalid-date' })
  })

  it('removes a person only when no expense or payment names them', () => {
    const expenses = [even(100, zoe, [zoe, amy]), even(100, amy, [zoe])]
    const payments: Payment[] = [{ from: bob, to: zoe, amount: 1, date: '2024-01-01' }]
    expect(checkRemovePerson(cat, expenses, payments)).toEqual({ ok: true })
    expect(checkRemovePerson(amy, expenses, payments)).toEqual({ ok: false, error: 'in-expenses', expenses: 2, payments: 0 })
    expect(checkRemovePerson(bob, expenses, payments)).toEqual({ ok: false, error: 'in-payments', expenses: 0, payments: 1 })
    expect(checkRemovePerson(zoe, expenses, payments)).toEqual({ ok: false, error: 'in-expenses', expenses: 2, payments: 1 })
  })
})

import { describe, expect, it } from 'vitest'
import { byCategory, byMonth, listTotal, matchesFilters, NO_FILTERS, normalizeText, type ExpenseFilters } from './expense-search'
import type { Group, GroupExpense } from './state/model'

const expense = (id: string, patch: Partial<GroupExpense> = {}): GroupExpense => ({
  id,
  description: 'Dinner',
  date: '2026-03-10',
  category: 'food',
  amount: 1000,
  currency: 'USD',
  payers: [{ person: 'a', amount: 1000 }],
  split: { kind: 'even', people: ['a', 'b'] },
  ...patch,
})

const cafe = expense('1', { description: 'Café Olé', date: '2026-01-31', category: 'fun' })
const receipt = expense('2', {
  description: 'Market',
  date: '2026-02-01',
  amount: 900,
  payers: [{ person: 'b', amount: 900 }],
  split: { kind: 'receipt', receipt: { lines: [{ name: 'Jamón', price: 900, sharers: ['c'] }], tax: 0, tip: 0 } },
})
// 10.00 EUR at 1.085 = 10.85 USD.
const euro = expense('3', { description: 'Museum', date: '2026-02-28', currency: 'EUR', rate: 1_085_000 })
// Payers add up to 5.00, not 10.00: the ledger refuses it.
const broken = expense('4', { description: 'Broken', date: '2026-03-01', payers: [{ person: 'a', amount: 500 }] })

const group: Group = {
  id: 'g',
  name: 'Trip',
  currency: 'USD',
  people: [
    { id: 'a', name: 'Ana' },
    { id: 'b', name: 'Bob' },
    { id: 'c', name: 'Cy' },
  ],
  categories: [
    { id: 'food', name: 'Food', builtin: 'food' },
    { id: 'fun', name: 'Fun', builtin: 'fun' },
    { id: 'other', name: 'Other', builtin: 'other' },
  ],
  expenses: [cafe, receipt, euro],
  series: [],
  payments: [],
}

const filter = (f: Partial<ExpenseFilters>, list = group.expenses) => list.filter((e) => matchesFilters(e, { ...NO_FILTERS, ...f })).map((e) => e.id)

describe('normalizeText', () => {
  it('lower-cases and strips accents', () => {
    expect(normalizeText('Café OLÉ Ñandú')).toBe('cafe ole nandu')
  })
})

describe('matchesFilters', () => {
  it('lets everything through with no filters', () => {
    expect(filter({})).toEqual(['1', '2', '3'])
  })

  it('finds text in the description or a receipt line name, ignoring capitals and accents', () => {
    expect(filter({ text: 'cafe' })).toEqual(['1'])
    expect(filter({ text: '  OLE ' })).toEqual(['1'])
    expect(filter({ text: 'jamon' })).toEqual(['2'])
    expect(filter({ text: 'nothing' })).toEqual([])
  })

  it('finds a person who paid or shares, including receipt line sharers', () => {
    expect(filter({ person: 'a' })).toEqual(['1', '3'])
    expect(filter({ person: 'b' })).toEqual(['1', '2', '3'])
    expect(filter({ person: 'c' })).toEqual(['2'])
  })

  it('filters by category', () => {
    expect(filter({ category: 'fun' })).toEqual(['1'])
    expect(filter({ category: 'other' })).toEqual([])
  })

  it('filters by an inclusive date range, either end optional', () => {
    expect(filter({ from: '2026-02-01' })).toEqual(['2', '3'])
    expect(filter({ to: '2026-02-01' })).toEqual(['1', '2'])
    expect(filter({ from: '2026-02-01', to: '2026-02-01' })).toEqual(['2'])
  })

  it('combines every filter', () => {
    expect(filter({ person: 'a', category: 'food', from: '2026-02-01', to: '2026-02-28', text: 'muse' })).toEqual(['3'])
    expect(filter({ person: 'c', category: 'food', text: 'muse' })).toEqual([])
  })
})

describe('totals in the home currency', () => {
  it('totals the listed expenses, converting foreign ones', () => {
    expect(listTotal(group, group.expenses)).toMatchObject({ total: 1000 + 900 + 1085, skipped: 0 })
    expect(listTotal(group, [euro]).total).toBe(1085)
    expect(listTotal(group, [])).toEqual({ rows: [], total: 0, skipped: 0 })
  })

  it('leaves out and counts expenses the ledger refuses', () => {
    expect(listTotal(group, [cafe, broken])).toMatchObject({ total: 1000, skipped: 1 })
  })

  it('sums per category, largest first, ties in category order', () => {
    const tie = { ...group, expenses: [cafe, expense('5', { category: 'other' }), expense('6', { category: 'food' })] }
    expect(byCategory(tie).rows).toEqual([
      { key: 'food', amount: 1000 },
      { key: 'fun', amount: 1000 },
      { key: 'other', amount: 1000 },
    ])
    expect(byCategory({ ...group, expenses: [...group.expenses, broken] })).toEqual({
      rows: [
        { key: 'food', amount: 1985 },
        { key: 'fun', amount: 1000 },
      ],
      total: 2985,
      skipped: 1,
    })
  })

  it('sums per month, newest month first', () => {
    expect(byMonth(group)).toEqual({
      rows: [
        { key: '2026-02', amount: 1985 },
        { key: '2026-01', amount: 1000 },
      ],
      total: 2985,
      skipped: 0,
    })
  })
})

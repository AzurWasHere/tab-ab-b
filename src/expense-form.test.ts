import { describe, expect, it } from 'vitest'
import { errorKey, formErrors, formFrom, newForm, preview, readForm, withSeveral, withSplit, type ExpenseForm } from './expense-form'
import type { Group } from './state/model'

const group: Group = {
  id: 'g',
  name: 'Trip',
  currency: 'USD',
  people: [
    { id: 'a', name: 'Bob' },
    { id: 'b', name: 'Ana' },
    { id: 'c', name: 'Cy', left: '2026-03-01' },
  ],
  categories: [
    { id: 'food', name: 'Food', builtin: 'food' },
    { id: 'other', name: 'Other', builtin: 'other' },
  ],
  expenses: [],
  series: [],
  payments: [],
}

/** A form for 2026-03-01 (Cy still there) with description and amount filled in. */
const form = (patch: Partial<ExpenseForm> = {}, lang: 'en' | 'es' = 'en'): ExpenseForm => ({
  ...newForm(group, lang, '2026-03-01'),
  description: 'Dinner',
  amount: lang === 'es' ? '1.000,00' : '1,000.00',
  ...patch,
})

describe('newForm', () => {
  it('starts on the date, in Other and the home currency, paid by the first person alphabetically, shared evenly by all', () => {
    const f = newForm(group, 'es', '2026-03-01')
    expect(f).toMatchObject({ date: '01/03/2026', category: 'other', currency: 'USD', payer: 'b', split: 'even', several: false })
    expect(f.sharers).toEqual(['a', 'b', 'c'])
  })
})

describe('readForm', () => {
  it('builds an even split, paid by one person, in Spanish number and date formats', () => {
    const { fields, errors } = readForm(group, form({}, 'es'), 'es')
    expect(errors).toEqual({})
    expect(fields).toEqual({
      description: 'Dinner',
      date: '2026-03-01',
      category: 'other',
      amount: 100000,
      currency: 'USD',
      payers: [{ person: 'b', amount: 100000 }],
      split: { kind: 'even', people: ['b', 'a', 'c'] },
    })
  })

  it('leaves out people who left before the date', () => {
    const { fields } = readForm(group, form({ date: '03/02/2026' }), 'en')
    expect(fields?.split).toEqual({ kind: 'even', people: ['b', 'a'] })
  })

  it('reads exact, percent and parts values, skipping blanks', () => {
    const exact = readForm(group, form({ split: 'exact', values: { a: '600', b: '400', c: ' ' } }), 'en')
    expect(exact.fields?.split).toEqual({ kind: 'exact', values: [{ person: 'b', value: 40000 }, { person: 'a', value: 60000 }] })
    const percent = readForm(group, form({ split: 'percent', values: { a: '33,33', b: '66,67' } }, 'es'), 'es')
    expect(percent.fields?.split).toEqual({ kind: 'percent', values: [{ person: 'b', value: 6667 }, { person: 'a', value: 3333 }] })
    const parts = readForm(group, withSplit(form(), 'parts'), 'en')
    expect(parts.fields?.split).toEqual({ kind: 'parts', values: ['b', 'a', 'c'].map((person) => ({ person, value: 1 })) })
  })

  it('reads several payers and a foreign rate', () => {
    const { fields } = readForm(group, form({ several: true, paid: { a: '250.50', b: '749.50' }, currency: 'EUR', rate: '1.085' }), 'en')
    expect(fields?.payers).toEqual([
      { person: 'b', amount: 74950 },
      { person: 'a', amount: 25050 },
    ])
    expect(fields?.rate).toBe(1_085_000)
  })

  it('reports every typing error at its field or person', () => {
    const { fields, errors } = readForm(
      group,
      form({ description: ' ', amount: '1.005', date: '31/02/2026', currency: 'EUR', rate: '', split: 'exact', values: { a: 'x' } }),
      'en',
    )
    expect(fields).toBeUndefined()
    expect(errors).toEqual({
      description: { kind: 'refusal', refusal: { error: 'missing-description' } },
      date: { kind: 'date', code: 'invalid-date' },
      amount: { kind: 'number', code: 'too-many-decimals', number: 'amount' },
      rate: { kind: 'number', code: 'empty', number: 'rate' },
      'share-a': { kind: 'number', code: 'invalid', number: 'amount' },
    })
  })

  it('refuses a payer who left before the date', () => {
    const { errors } = readForm(group, form({ payer: 'c', date: '03/02/2026' }), 'en')
    expect(errors.payer).toEqual({ kind: 'refusal', refusal: { error: 'person-left' } })
  })
})

describe('formErrors', () => {
  it('maps the action layer refusal of a wrong sum to the sharers, then clears when fixed', () => {
    const wrong = form({ split: 'exact', values: { a: '600', b: '300' } })
    expect(Object.keys(formErrors(group, wrong, 'en'))).toEqual(['sharers'])
    expect(formErrors(group, { ...wrong, values: { a: '600', b: '400' } }, 'en')).toEqual({})
  })

  it('maps payers not adding up to the payers group', () => {
    const errors = formErrors(group, form({ several: true, paid: { a: '100' } }), 'en')
    expect(errors.payers).toMatchObject({ refusal: { error: 'payers-sum-mismatch' } })
  })
})

describe('errorKey', () => {
  const fields = readForm(group, form({ split: 'percent', values: { a: '50', b: '50' }, several: true, paid: { a: '1000' } }), 'en').fields!
  it('points at the right person with at', () => {
    expect(errorKey({ error: 'invalid-value', at: 1 }, fields, group, true)).toBe('share-a')
    expect(errorKey({ error: 'payers-invalid-value', at: 0 }, fields, group, true)).toBe('paid-a')
    expect(errorKey({ error: 'person-left', at: 1 }, fields, group, true)).toBe('share-b')
    expect(errorKey({ error: 'payers-sum-mismatch' }, fields, group, false)).toBe('payer')
    expect(errorKey({ error: 'unknown-expense' }, fields, group, true)).toBe('form')
  })
})

describe('preview', () => {
  it('shows even shares with the penny rule, in the home currency when foreign', () => {
    const p = preview(group, form({ amount: '10', currency: 'EUR', rate: '1.5' }), 'en')
    expect(p.home).toBe(1500)
    // 10.00 / 3: Ana gets the leftover cent (alphabetical), and again after conversion (15.00 / 3 with fractions dropped).
    expect(p.shares).toEqual({ b: { amount: 334, home: 502 }, a: { amount: 333, home: 499 }, c: { amount: 333, home: 499 } })
  })

  it('shows what is left to assign for exact amounts, percentages and payers', () => {
    expect(preview(group, form({ split: 'exact', values: { a: '600', b: '500' } }), 'en')).toMatchObject({ left: -10000 })
    expect(preview(group, form({ split: 'exact', values: { a: '600', b: '400' } }), 'en').left).toBe(0)
    expect(preview(group, form({ amount: '', split: 'percent', values: { a: '33.33' } }), 'en').left).toBe(6667)
    expect(preview(group, withSeveral(form(), true), 'en').paidLeft).toBe(0)
  })

  it('shows no shares while a value is unreadable', () => {
    expect(preview(group, form({ split: 'parts', values: { a: '1', b: 'x' } }), 'en').shares).toBeUndefined()
  })
})

describe('formFrom', () => {
  it('reopens a saved expense as typed text that reads back the same', () => {
    const fields = readForm(group, form({ several: true, paid: { a: '1.234,5', b: '' }, amount: '1.234,50', currency: 'EUR', rate: '1,000001', split: 'percent', values: { a: '12,5', b: '87,5' } }, 'es'), 'es').fields!
    const reopened = formFrom(fields, 'es')
    expect(reopened).toMatchObject({ amount: '1.234,50', rate: '1,000001', values: { a: '12,5', b: '87,5' } })
    expect(readForm(group, reopened, 'es').fields).toEqual(fields)
  })
})

import { describe, expect, it } from 'vitest'
import { errorKey, formErrors, formFrom, newForm, preview, readForm, withReceipt, withSeveral, withSplit, type ExpenseForm } from './expense-form'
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

describe('receipt', () => {
  /** Pizza for all three, wine for Ana and Bob, salad for Cy, with tax and tip: leftover cents at every step. */
  const receipt = (patch: Partial<ExpenseForm> = {}, lang: 'en' | 'es' = 'en'): ExpenseForm => {
    const base = withReceipt(form({ amount: '' }, lang), true)
    const [first] = base.lines
    return {
      ...base,
      lines: [
        { ...first, name: 'Pizza', price: '10', sharers: ['a', 'b', 'c'] },
        { key: 'wine', name: 'Wine', price: '5', sharers: ['a', 'b'] },
        { key: 'salad', name: 'Salad', price: lang === 'es' ? '3,01' : '3.01', sharers: ['c'] },
      ],
      tax: '1',
      tip: '2',
      ...patch,
    }
  }

  it('starts with one line shared by the even split’s sharers, and keeps the lines when switched off', () => {
    const on = withReceipt(form({ sharers: ['a', 'b'] }), true)
    expect(on.lines).toMatchObject([{ name: '', price: '', sharers: ['a', 'b'] }])
    expect(withReceipt(on, false).lines).toBe(on.lines)
  })

  it('reads lines, tax and tip, with the amount computed, in Spanish', () => {
    const { fields, errors } = readForm(group, receipt({}, 'es'), 'es')
    expect(errors).toEqual({})
    expect(fields).toMatchObject({ amount: 2101, payers: [{ person: 'b', amount: 2101 }] })
    expect(fields?.split).toEqual({
      kind: 'receipt',
      receipt: {
        lines: [
          { name: 'Pizza', price: 1000, sharers: ['b', 'a', 'c'] },
          { name: 'Wine', price: 500, sharers: ['b', 'a'] },
          { name: 'Salad', price: 301, sharers: ['c'] },
        ],
        tax: 100,
        tip: 200,
      },
    })
  })

  it('reads a blank or zero tax and tip as zero, and reports typing errors at the line or field', () => {
    expect(readForm(group, receipt({ tax: '', tip: '0' }), 'en').fields?.split).toMatchObject({ receipt: { tax: 0, tip: 0 } })
    const lines = receipt().lines.map((l, i) => (i === 1 ? { ...l, price: '0' } : l))
    expect(readForm(group, receipt({ lines, tip: '-1' }), 'en').errors).toEqual({
      'line-1-price': { kind: 'number', code: 'zero', number: 'amount' },
      tip: { kind: 'number', code: 'negative', number: 'amount' },
    })
  })

  it('previews the amount and each share: lines evenly, tax and tip in proportion, penny rule each time, in the home currency too', () => {
    const p = preview(group, receipt({ currency: 'EUR', rate: '2' }), 'en')
    expect(p.amount).toBe(2101)
    expect(p.home).toBe(4202)
    // Lines: Ana 3.34 + 2.50, Bob 3.33 + 2.50, Cy 3.33 + 3.01. Tax and tip leftovers go to Ana, then Bob.
    expect(p.shares).toEqual({ b: { amount: 682, home: 1364 }, a: { amount: 680, home: 1360 }, c: { amount: 739, home: 1478 } })
  })

  it('previews the amount but no shares while a line has nobody; nothing while a price is unreadable', () => {
    const nobody = receipt().lines.map((l, i) => (i === 2 ? { ...l, sharers: [] } : l))
    expect(preview(group, receipt({ lines: nobody }), 'en')).toEqual({ amount: 2101 })
    const unreadable = receipt().lines.map((l, i) => (i === 2 ? { ...l, price: 'x' } : l))
    expect(preview(group, receipt({ lines: unreadable }), 'en')).toEqual({})
  })

  it('points the action layer refusals at the line, tax or tip', () => {
    const blank = receipt().lines.map((l, i) => (i === 1 ? { ...l, name: ' ' } : l))
    expect(Object.keys(formErrors(group, receipt({ lines: blank }), 'en'))).toEqual(['line-1-name'])
    // Cy left before 03/02/2026, so is not read: the salad has nobody.
    expect(Object.keys(formErrors(group, receipt({ date: '03/02/2026' }), 'en'))).toEqual(['line-2-sharers'])
    const fields = readForm(group, receipt(), 'en').fields!
    expect(errorKey({ error: 'invalid-price', at: 2 }, fields, group, false)).toBe('line-2-price')
    expect(errorKey({ error: 'duplicate-person', at: 0 }, fields, group, false)).toBe('line-0-sharers')
    expect(errorKey({ error: 'invalid-tax' }, fields, group, false)).toBe('tax')
    expect(errorKey({ error: 'invalid-tip' }, fields, group, false)).toBe('tip')
    expect(errorKey({ error: 'no-lines' }, fields, group, false)).toBe('lines')
    expect(errorKey({ error: 'person-left', at: 2 }, fields, group, false)).toBe('line-0-sharers')
  })

  it('reopens a saved receipt with its lines, tax and tip, reading back the same', () => {
    const fields = readForm(group, receipt({ tax: '' }, 'es'), 'es').fields!
    const reopened = formFrom(fields, 'es')
    expect(reopened).toMatchObject({ receipt: true, tax: '', tip: '2,00' })
    expect(reopened.lines.map(({ name, price, sharers }) => ({ name, price, sharers }))).toEqual([
      { name: 'Pizza', price: '10,00', sharers: ['b', 'a', 'c'] },
      { name: 'Wine', price: '5,00', sharers: ['b', 'a'] },
      { name: 'Salad', price: '3,01', sharers: ['c'] },
    ])
    expect(new Set(reopened.lines.map((l) => l.key)).size).toBe(3)
    expect(readForm(group, reopened, 'es').fields).toEqual(fields)
  })

  it('starts several payers with the receipt total', () => {
    expect(withSeveral(receipt(), true, '21.01').paid).toEqual({ b: '21.01' })
  })
})

describe('repeat', () => {
  it('reads no repeat by default, and every week or month, forever or until a date typed in the language', () => {
    expect(readForm(group, form(), 'en').repeat).toBeUndefined()
    expect(readForm(group, form({ repeat: 'month' }), 'en').repeat).toEqual({ every: 'month' })
    expect(readForm(group, form({ repeat: 'week', until: ' ' }), 'en').repeat).toEqual({ every: 'week' })
    expect(readForm(group, form({ repeat: 'week', until: '31/12/2026' }, 'es'), 'es').repeat).toEqual({ every: 'week', until: '2026-12-31' })
    // A typed end date is ignored once the expense does not repeat.
    expect(readForm(group, form({ repeat: 'never', until: 'x' }), 'en')).toMatchObject({ errors: {} })
  })

  it('shows an unreadable end date, and one before the first date, at the end date', () => {
    expect(readForm(group, form({ repeat: 'month', until: '13/45/2026' }), 'en').errors).toEqual({
      until: { kind: 'date', code: 'invalid-date' },
    })
    expect(formErrors(group, form({ repeat: 'month', until: '02/28/2026' }), 'en')).toEqual({
      until: { kind: 'refusal', refusal: { ok: false, error: 'invalid-until' } },
    })
    expect(formErrors(group, form({ repeat: 'month', until: '03/01/2026' }), 'en')).toEqual({})
  })

  it('reopens a series with its repeat, reading back the same', () => {
    const { fields, repeat } = readForm(group, form({ repeat: 'month', until: '31/12/2026' }, 'es'), 'es')
    const reopened = formFrom(fields!, 'es', repeat)
    expect(reopened).toMatchObject({ repeat: 'month', until: '31/12/2026' })
    expect(readForm(group, reopened, 'es').repeat).toEqual(repeat)
    expect(formFrom(fields!, 'es')).toMatchObject({ repeat: 'never', until: '' })
  })
})

import { describe as group, expect, it } from 'vitest'
import { describe, errorText, formatDate, formatMonth, MESSAGES, parseDate } from './i18n'
import { BUILTIN_CATEGORY_NAMES } from './state/actions'
import type { BuiltinCategory, LogEntry } from './state/model'

group('dates per language', () => {
  it('formats English month/day/year and Spanish day/month/year', () => {
    expect(formatDate('2026-02-07', 'en')).toBe('02/07/2026')
    expect(formatDate('2026-02-07', 'es')).toBe('07/02/2026')
  })

  it('writes a month in words in each language', () => {
    expect(formatMonth('2026-12', 'en')).toBe('December 2026')
    expect(formatMonth('2026-12', 'es')).toBe('diciembre de 2026')
    expect(formatMonth('2027-01', 'en')).toBe('January 2027')
  })

  it('reads typed dates in the language order', () => {
    expect(parseDate('2/7/2026', 'en')).toEqual({ ok: true, value: '2026-02-07' })
    expect(parseDate(' 07/02/2026 ', 'es')).toEqual({ ok: true, value: '2026-02-07' })
    expect(parseDate('7-2-2026', 'es')).toEqual({ ok: true, value: '2026-02-07' })
  })

  it('refuses empty, malformed and impossible dates', () => {
    expect(parseDate('  ', 'en')).toEqual({ ok: false, error: 'empty' })
    expect(parseDate('2026-02-07', 'en')).toEqual({ ok: false, error: 'invalid-date' })
    expect(parseDate('13/01/2026', 'en')).toEqual({ ok: false, error: 'invalid-date' })
    expect(parseDate('31/04/2026', 'es')).toEqual({ ok: false, error: 'invalid-date' })
    expect(parseDate('29/02/2025', 'es')).toEqual({ ok: false, error: 'invalid-date' })
    expect(parseDate('29/02/2024', 'es')).toEqual({ ok: true, value: '2024-02-29' })
  })

  it('accepts only years 1900 to 2100', () => {
    expect(parseDate('1/5/0226', 'en')).toEqual({ ok: false, error: 'invalid-date' })
    expect(parseDate('31/12/1899', 'es')).toEqual({ ok: false, error: 'invalid-date' })
    expect(parseDate('1/1/2101', 'en')).toEqual({ ok: false, error: 'invalid-date' })
    expect(parseDate('1/1/1900', 'en')).toEqual({ ok: true, value: '1900-01-01' })
    expect(parseDate('31/12/2100', 'es')).toEqual({ ok: true, value: '2100-12-31' })
  })
})

const g = { group: 'Trip' }
const expense = { ...g, description: 'Taxi', amount: 123456, currency: 'EUR', date: '2026-02-07' }
const payment = { ...g, from: 'Ana', to: 'Ben', amount: 500, currency: 'USD', date: '2026-02-07' }
const entries: LogEntry[] = [
  { code: 'create-group', params: { name: 'Trip', currency: 'EUR' } },
  { code: 'rename-group', params: { ...g, from: 'Trip', to: 'Road trip' } },
  { code: 'set-group-currency', params: { ...g, from: 'EUR', to: 'USD' } },
  { code: 'delete-group', params: { name: 'Trip' } },
  { code: 'add-person', params: { ...g, name: 'Ana' } },
  { code: 'rename-person', params: { ...g, from: 'Ana', to: 'Anna' } },
  { code: 'set-left', params: { ...g, name: 'Ana', date: '2026-02-07' } },
  { code: 'clear-left', params: { ...g, name: 'Ana' } },
  { code: 'remove-person', params: { ...g, name: 'Ana' } },
  { code: 'add-category', params: { ...g, name: 'Gifts' } },
  { code: 'rename-category', params: { ...g, from: 'Food', key: 'food', to: 'Meals' } },
  { code: 'delete-category', params: { ...g, name: 'Fun', key: 'fun' } },
  { code: 'add-expense', params: { ...expense, every: 'month' } },
  { code: 'edit-expense', params: { ...expense, scope: 'this-and-later' } },
  { code: 'delete-expense', params: expense },
  { code: 'add-payment', params: payment },
  { code: 'edit-payment', params: payment },
  { code: 'delete-payment', params: payment },
]

group('history text', () => {
  it('describes every code in both languages with no missing parameter', () => {
    for (const t of Object.values(MESSAGES)) {
      for (const entry of [...entries, ...entries.map((e) => ({ code: 'undo', params: { action: e.code, ...e.params } }))]) {
        const text = describe(t, entry)
        expect(text).not.toMatch(/undefined|NaN/)
        expect(text).not.toBe(entry.code)
      }
    }
  })

  it('formats amounts, dates, repeats and built-in categories per language', () => {
    const add = entries[12]
    expect(describe(MESSAGES.en, add)).toBe('Added expense “Taxi”, €1,234.56 on 02/07/2026, repeating monthly, in “Trip”')
    expect(describe(MESSAGES.es, add)).toBe('Se añadió el gasto «Taxi», 1.234,56 € el 07/02/2026, se repite cada mes, en «Trip»')
    expect(describe(MESSAGES.es, entries[11])).toBe('Se eliminó la categoría «Ocio» de «Trip»')
    expect(describe(MESSAGES.en, { code: 'redo', params: { action: 'delete-group', name: 'Trip' } })).toBe(
      'Redid: Deleted group “Trip”',
    )
  })

  it('shows an unknown code as itself', () => {
    expect(describe(MESSAGES.en, { code: 'future-thing', params: {} })).toBe('future-thing')
  })
})

it('keeps every translated built-in category name in the action layer list', () => {
  for (const t of Object.values(MESSAGES)) {
    for (const [key, name] of Object.entries(t.categories)) {
      expect(BUILTIN_CATEGORY_NAMES[key as BuiltinCategory]).toContain(name)
    }
  }
})

it('adds where a person still appears to a refusal with counts', () => {
  expect(errorText(MESSAGES.en, { error: 'in-expenses', counts: { expenses: 2, payments: 1, series: 0 } })).toBe(
    'This person is in expenses, so they cannot be removed. It appears in: 2 expenses, 1 payment.',
  )
})

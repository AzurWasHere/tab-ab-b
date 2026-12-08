import { describe, expect, it } from 'vitest'
import { csvCell, expensesCsv, toCsv } from './csv'
import { MESSAGES } from './i18n'
import { applyAction, type DataAction } from './state/actions'
import type { Data, ExpenseFields } from './state/model'

describe('CSV cells', () => {
  it('quote per RFC 4180 only when needed', () => {
    expect(csvCell('plain', ',')).toBe('plain')
    expect(csvCell('a,b', ',')).toBe('"a,b"')
    expect(csvCell('a,b', ';')).toBe('a,b')
    expect(csvCell('a;b', ';')).toBe('"a;b"')
    expect(csvCell('say "hi"', ',')).toBe('"say ""hi"""')
    expect(csvCell('two\nlines', ',')).toBe('"two\nlines"')
  })

  it('defuse anything Excel would read as a formula', () => {
    expect(['=1', '+1', '-1', '@A1', '\t1'].map((c) => csvCell(c, ';'))).toEqual(["'=1", "'+1", "'-1", "'@A1", "'\t1"])
    expect(csvCell('\r1', ';')).toBe('"\'\r1"')
    expect(csvCell('=HYPERLINK("x")', ',')).toBe('"\'=HYPERLINK(""x"")"')
    expect(csvCell('a=b', ',')).toBe('a=b')
  })

  it('make a file with a UTF-8 BOM and CRLF line ends', () => {
    expect(toCsv([['a', 'b'], ['c', 'd']], ',')).toBe('\uFEFFa,b\r\nc,d\r\n')
  })
})

describe('expenses as CSV', () => {
  function group() {
    let data: Data = { groups: [] }
    let n = 0
    const run = (action: DataAction) => {
      const result = applyAction(data, action, { today: '2026-03-31', newId: () => `id${String(++n).padStart(4, '0')}` })
      if (!result.ok) throw new Error(result.error)
      data = result.value.data
      return result.value.value!
    }
    const g = run({ type: 'create-group', name: 'Trip', currency: 'EUR' })
    const zoe = run({ type: 'add-person', group: g, name: 'Zoe' })
    const ana = run({ type: 'add-person', group: g, name: 'Ana' })
    const cat = (key: string) => data.groups[0].categories.find((c) => c.builtin === key)!.id
    const add = (expense: ExpenseFields) => run({ type: 'add-expense', group: g, expense })
    add({
      description: 'Hotel, 2 nights',
      date: '2026-03-05',
      category: cat('housing'),
      amount: 123456,
      currency: 'USD',
      rate: 925000,
      payers: [
        { person: ana, amount: 100000 },
        { person: zoe, amount: 23456 },
      ],
      split: { kind: 'even', people: [ana, zoe] },
    })
    add({
      description: '=cmd()',
      date: '2026-03-01',
      category: cat('food'),
      amount: 1001,
      currency: 'EUR',
      payers: [{ person: zoe, amount: 1001 }],
      split: { kind: 'even', people: [ana, zoe] },
    })
    return data.groups[0]
  }

  it('lists every expense oldest first with English headers, `,` and `1234.56`', () => {
    const lines = expensesCsv(group(), MESSAGES.en).split('\r\n')
    expect(lines[0]).toBe(
      '\uFEFFDate,Description,Category,Amount,Currency,Rate,Amount in EUR,Paid by,Share of Ana (EUR),Share of Zoe (EUR)',
    )
    // Even split of 10.01: the leftover cent goes to Ana, first by name.
    expect(lines[1]).toBe("2026-03-01,'=cmd(),Food,10.01,EUR,,10.01,Zoe: 10.01,5.01,5.00")
    // 1234.56 USD at 0.925 = 1141.968 → 1141.97 EUR.
    expect(lines[2]).toBe('2026-03-05,"Hotel, 2 nights",Housing,1234.56,USD,0.925,1141.97,Ana: 1000.00; Zoe: 234.56,570.99,570.98')
    expect(lines.slice(3)).toEqual([''])
  })

  it('uses Spanish headers and category names, `;` and `1234,56` in Spanish', () => {
    const lines = expensesCsv(group(), MESSAGES.es).split('\r\n')
    expect(lines[0]).toBe(
      '\uFEFFFecha;Descripción;Categoría;Importe;Moneda;Tipo de cambio;Importe en EUR;Pagado por;Parte de Ana (EUR);Parte de Zoe (EUR)',
    )
    expect(lines[2]).toBe('2026-03-05;Hotel, 2 nights;Vivienda;1234,56;USD;0,925;1141,97;"Ana: 1000,00; Zoe: 234,56";570,99;570,98')
  })
})

import { describe, expect, it } from 'vitest'
import { emptyTab, parseTabData, parseTabText, validateExpense } from './index.ts'

const people = [
  { id: 'a', name: 'Amy' },
  { id: 'b', name: 'Bob' },
]

describe('validateExpense', () => {
  it('returns the cleaned expense without an id', () => {
    expect(
      validateExpense({ description: ' Dinner ', amountText: '10', paidBy: 'a', sharedWith: ['a', 'b'] }, people),
    ).toEqual({
      ok: true,
      value: { description: 'Dinner', amountCents: 1000, paidBy: 'a', sharedWith: ['a', 'b'] },
    })
  })

  it('returns an error for every bad field', () => {
    expect(validateExpense({ description: '', amountText: 'x', paidBy: '', sharedWith: [] }, people)).toEqual({
      ok: false,
      errors: {
        description: "Description can't be blank.",
        amountText: 'Enter the amount as a number, like 12.50, with no letters, commas or symbols.',
        paidBy: 'Choose who paid.',
        sharedWith: 'Choose at least one person to share it with.',
      },
    })
  })

  it('rejects unknown or repeated sharers', () => {
    const base = { description: 'Taxi', amountText: '5', paidBy: 'a' }
    for (const sharedWith of [['zzz'], ['a', 'a']]) {
      const result = validateExpense({ ...base, sharedWith }, people)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(Object.keys(result.errors)).toEqual(['sharedWith'])
    }
  })
})

const valid = () => ({
  version: 1,
  people: [
    { id: 'a', name: 'Amy' },
    { id: 'b', name: 'Bob' },
  ],
  expenses: [{ id: 'e1', description: 'Dinner', amountCents: 1000, paidBy: 'a', sharedWith: ['a', 'b'] }],
})

function errorOf(data: unknown): string {
  const result = parseTabData(data)
  if (result.ok) throw new Error('expected an error')
  return result.error
}

describe('parseTabData', () => {
  it('accepts a valid state and the empty state', () => {
    expect(parseTabData(valid())).toEqual({ ok: true, value: valid() })
    expect(parseTabData(emptyTab())).toEqual({ ok: true, value: emptyTab() })
  })

  it('drops unknown fields and normalizes names and descriptions', () => {
    const data = valid() as Record<string, unknown> & ReturnType<typeof valid>
    data.extra = 1
    Object.assign(data.people[0], { name: '  Amy  ', age: 3 })
    Object.assign(data.expenses[0], { description: ' Dinner ', note: 'x' })
    expect(parseTabData(data)).toEqual({ ok: true, value: valid() })
  })

  it.each([
    [null, 'This is not Tab data: expected a JSON object.'],
    [[], 'This is not Tab data: expected a JSON object.'],
    ['text', 'This is not Tab data: expected a JSON object.'],
    [{ people: [], expenses: [] }, 'This Tab data has no version number.'],
    [{ version: 2, people: [], expenses: [] }, 'This Tab data has an unknown version; expected version 1.'],
    [{ version: '1', people: [], expenses: [] }, 'This Tab data has an unknown version; expected version 1.'],
    [{ version: 1, expenses: [] }, 'This Tab data has no list of people.'],
    [{ version: 1, people: [] }, 'This Tab data has no list of expenses.'],
  ])('rejects %j', (data, error) => {
    expect(errorOf(data)).toBe(error)
  })

  type Data = ReturnType<typeof valid>
  it.each<[string, (d: Data) => void, string]>([
    ['person not an object', (d) => ((d.people as unknown[])[1] = 'Bob'), 'Person 2 is not a valid entry.'],
    ['person missing id', (d) => delete (d.people[1] as Partial<Data['people'][0]>).id, 'Person 2 has no id.'],
    ['person blank id', (d) => (d.people[1].id = ''), 'Person 2 has no id.'],
    ['duplicate person id', (d) => (d.people[1].id = 'a'), 'Person 2 has the same id as another person.'],
    ['person missing name', (d) => ((d.people[1] as { name: unknown }).name = 5), 'Person 2 has no name.'],
    ['blank name', (d) => (d.people[1].name = '  '), "Person 2 has an invalid name. Name can't be blank."],
    ['long name', (d) => (d.people[1].name = 'b'.repeat(51)), 'Person 2 has an invalid name. Name must be 50 characters or fewer.'],
    ['duplicate name', (d) => (d.people[1].name = ' AMY'), 'Person 2 has an invalid name. There is already someone called "Amy".'],
    ['expense not an object', (d) => ((d.expenses as unknown[])[0] = null), 'Expense 1 is not a valid entry.'],
    ['expense missing id', (d) => ((d.expenses[0] as { id: unknown }).id = 7), 'Expense 1 has no id.'],
    ['duplicate expense id', (d) => d.expenses.push({ ...d.expenses[0] }), 'Expense 2 has the same id as another expense.'],
    ['missing description', (d) => ((d.expenses[0] as { description: unknown }).description = null), 'Expense 1 has no description.'],
    ['blank description', (d) => (d.expenses[0].description = ' '), "Expense 1 has an invalid description. Description can't be blank."],
    ['long description', (d) => (d.expenses[0].description = 'x'.repeat(101)), 'Expense 1 has an invalid description. Description must be 100 characters or fewer.'],
    ...[0, -100, 10.5, 100_000_001, '1000', Number.NaN, Infinity].map(
      (amountCents) =>
        [
          `amount ${String(amountCents)}`,
          (d: Data) => ((d.expenses[0] as { amountCents: unknown }).amountCents = amountCents),
          'Expense 1 ("Dinner") has an invalid amount: it must be from 0.01 to 1000000.00.',
        ] as [string, (d: Data) => void, string],
    ),
    ['unknown payer', (d) => (d.expenses[0].paidBy = 'z'), 'Expense 1 ("Dinner") is paid by someone who is not in the group.'],
    ['missing payer', (d) => delete (d.expenses[0] as { paidBy?: string }).paidBy, 'Expense 1 ("Dinner") is paid by someone who is not in the group.'],
    ['sharers not a list', (d) => ((d.expenses[0] as { sharedWith: unknown }).sharedWith = 'a'), 'Expense 1 ("Dinner") has no list of people sharing it.'],
    ['no sharers', (d) => (d.expenses[0].sharedWith = []), 'Expense 1 ("Dinner") is not shared with anyone.'],
    ['unknown sharer', (d) => d.expenses[0].sharedWith.push('z'), 'Expense 1 ("Dinner") is shared with someone who is not in the group.'],
    ['duplicate sharer', (d) => d.expenses[0].sharedWith.push('b'), 'Expense 1 ("Dinner") lists the same person twice.'],
  ])('rejects %s', (_, change, error) => {
    const data = valid()
    change(data)
    expect(errorOf(data)).toBe(error)
  })

  it('accepts the largest amount', () => {
    const data = valid()
    data.expenses[0].amountCents = 100_000_000
    expect(parseTabData(data).ok).toBe(true)
  })

  it('reads a backup-sized list quickly', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Person ${i}` }))
    const people = many(30_000)
    const expenses = people.map((p, i) => ({
      id: `e${i}`,
      description: 'Snack',
      amountCents: 100,
      paidBy: p.id,
      sharedWith: [p.id, people[(i + 1) % people.length].id],
    }))
    const text = JSON.stringify({ version: 1, people, expenses })
    const start = performance.now()
    const result = parseTabText(text)
    expect(performance.now() - start).toBeLessThan(2000)
    expect(result.ok && result.value.people.length).toBe(30_000)

    const late = many(30_000)
    late.push({ id: 'last', name: ' person   29999 ' })
    expect(errorOf({ version: 1, people: late, expenses: [] })).toBe(
      'Person 30001 has an invalid name. There is already someone called "Person 29999".',
    )
  })

  it('never throws, even on hostile input', () => {
    const hostile = {
      version: 1,
      get people(): never {
        throw new Error('boom')
      },
    }
    expect(errorOf(hostile)).toBe('This Tab data could not be read.')
    for (const input of [undefined, 0, true, Symbol('x'), () => 1, new Map(), Object.create(null)]) {
      expect(() => parseTabData(input)).not.toThrow()
    }
  })
})

describe('parseTabText', () => {
  it('parses JSON text through parseTabData', () => {
    expect(parseTabText(JSON.stringify(valid()))).toEqual({ ok: true, value: valid() })
    expect(parseTabText('{"version":1}')).toEqual({ ok: false, error: 'This Tab data has no list of people.' })
  })

  it('rejects text that is not JSON', () => {
    expect(parseTabText('not json')).toEqual({ ok: false, error: 'This is not Tab data: it is not valid JSON.' })
    expect(parseTabText('')).toEqual({ ok: false, error: 'This is not Tab data: it is not valid JSON.' })
  })
})

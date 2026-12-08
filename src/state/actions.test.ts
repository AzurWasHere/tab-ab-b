import { describe, expect, it } from 'vitest'
import { applyAction, regenerate, type DataAction, type Outcome, type Applied } from './actions'
import { LISTS, groupBalances, idMaker, type Data, type ExpenseFields, type Group, type Id } from './model'

const value = <T>(result: Outcome<T>): T => {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error}`)
  return result.value
}

/** A group "Trip" (USD) with Amy, Bob and Cat, and a runner that keeps the data. */
function world(today = '2026-03-31') {
  let data: Data = { groups: [] }
  let n = 0
  const ctx = { today, newId: () => `id${String(++n).padStart(4, '0')}` }
  const run = (action: DataAction, day = today): Outcome<Applied> => {
    const result = applyAction(data, action, { ...ctx, today: day })
    if (result.ok) data = result.value.data
    return result
  }
  const id = (result: Outcome<Applied>): Id => value(result).value!
  const group = id(run({ type: 'create-group', name: 'Trip', currency: 'USD' }))
  const amy = id(run({ type: 'add-person', group, name: 'Amy' }))
  const bob = id(run({ type: 'add-person', group, name: 'Bob' }))
  const cat = id(run({ type: 'add-person', group, name: 'Cat' }))
  const g = () => data.groups.find((x) => x.id === group)!
  const category = (key: string) => g().categories.find((c) => c.builtin === key)!.id
  const expense = (amount: number, extra: Partial<ExpenseFields> = {}): ExpenseFields => ({
    description: 'Dinner',
    date: '2026-03-01',
    category: category('food'),
    amount,
    currency: 'USD',
    payers: [{ person: amy, amount }],
    split: { kind: 'even', people: [amy, bob, cat] },
    ...extra,
  })
  return { run, id, group, amy, bob, cat, g, category, expense, data: () => data }
}

describe('groups', () => {
  it('creates a group with the five starting categories', () => {
    const w = world()
    expect(w.g().categories.map((c) => [c.name, c.builtin])).toEqual([
      ['Food', 'food'],
      ['Travel', 'travel'],
      ['Housing', 'housing'],
      ['Fun', 'fun'],
      ['Other', 'other'],
    ])
  })

  it('refuses blank and duplicate names, ignoring capitals and spaces', () => {
    const w = world()
    expect(w.run({ type: 'create-group', name: '  ', currency: 'USD' })).toMatchObject({ error: 'missing-name' })
    expect(w.run({ type: 'create-group', name: '  trip ', currency: 'EUR' })).toMatchObject({ error: 'duplicate-name' })
    expect(w.run({ type: 'create-group', name: 'House', currency: 'JPY' as never })).toMatchObject({ error: 'invalid-currency' })
    value(w.run({ type: 'create-group', name: ' Shared   house ', currency: 'EUR' }))
    expect(w.data().groups.map((g) => g.name)).toEqual(['Trip', 'Shared house'])
    expect(w.run({ type: 'rename-group', group: w.group, name: 'shared HOUSE' })).toMatchObject({ error: 'duplicate-name' })
    value(w.run({ type: 'rename-group', group: w.group, name: 'TRIP' }))
    expect(w.g().name).toBe('TRIP')
  })

  it('changes the home currency only while there are no expenses or payments', () => {
    const w = world()
    value(w.run({ type: 'set-group-currency', group: w.group, currency: 'EUR' }))
    expect(w.g().currency).toBe('EUR')
    value(w.run({ type: 'add-payment', group: w.group, payment: { from: w.amy, to: w.bob, amount: 100, date: '2026-03-01' } }))
    expect(w.run({ type: 'set-group-currency', group: w.group, currency: 'USD' })).toMatchObject({ error: 'currency-locked' })
  })

  it('deletes a group and refuses unknown ones', () => {
    const w = world()
    value(w.run({ type: 'delete-group', group: w.group }))
    expect(w.data().groups).toEqual([])
    expect(w.run({ type: 'add-person', group: w.group, name: 'X' })).toMatchObject({ error: 'unknown-group' })
  })
})

describe('people', () => {
  it('refuses blank and duplicate names; rename keeps the id', () => {
    const w = world()
    expect(w.run({ type: 'add-person', group: w.group, name: ' ' })).toMatchObject({ error: 'missing-name' })
    expect(w.run({ type: 'add-person', group: w.group, name: ' AMY ' })).toMatchObject({ error: 'duplicate-name' })
    expect(w.run({ type: 'rename-person', group: w.group, id: w.amy, name: 'bob' })).toMatchObject({ error: 'duplicate-name' })
    value(w.run({ type: 'rename-person', group: w.group, id: w.amy, name: 'Ana' }))
    expect(w.g().people.find((p) => p.id === w.amy)!.name).toBe('Ana')
  })

  it('sets and clears a leave date, refusing one before an expense they are in', () => {
    const w = world()
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '2026-03-10' }) }))
    expect(w.run({ type: 'set-left', group: w.group, id: w.bob, date: '2026-03-09' })).toEqual({
      ok: false,
      error: 'in-later-expense',
      at: 0,
    })
    expect(w.run({ type: 'set-left', group: w.group, id: w.bob, date: '2026-02-30' })).toMatchObject({ error: 'invalid-date' })
    value(w.run({ type: 'set-left', group: w.group, id: w.bob, date: '2026-03-10' }))
    expect(w.g().people[1].left).toBe('2026-03-10')
    expect(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '2026-03-11' }) })).toEqual({
      ok: false,
      error: 'person-left',
      at: 1,
    })
    value(w.run({ type: 'clear-left', group: w.group, id: w.bob }))
    expect(w.g().people[1]).not.toHaveProperty('left')
  })

  it('removes a person only when unused, otherwise says where with counts', () => {
    const w = world()
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300) }))
    value(w.run({ type: 'add-payment', group: w.group, payment: { from: w.bob, to: w.amy, amount: 100, date: '2026-03-02' } }))
    expect(w.run({ type: 'remove-person', group: w.group, id: w.bob })).toEqual({
      ok: false,
      error: 'in-expenses',
      counts: { expenses: 1, payments: 1, series: 0 },
    })
    const dave = w.id(w.run({ type: 'add-person', group: w.group, name: 'Dave' }))
    value(w.run({ type: 'add-payment', group: w.group, payment: { from: dave, to: w.amy, amount: 100, date: '2026-03-02' } }))
    expect(w.run({ type: 'remove-person', group: w.group, id: dave })).toMatchObject({ error: 'in-payments' })
    const eve = w.id(w.run({ type: 'add-person', group: w.group, name: 'Eve' }))
    const future = w.expense(300, { date: '2027-01-01', payers: [{ person: eve, amount: 300 }], split: { kind: 'even', people: [eve] } })
    value(w.run({ type: 'add-expense', group: w.group, expense: future, repeat: { every: 'month' } }))
    expect(w.run({ type: 'remove-person', group: w.group, id: eve })).toEqual({
      ok: false,
      error: 'in-series',
      counts: { expenses: 0, payments: 0, series: 1 },
    })
    const fay = w.id(w.run({ type: 'add-person', group: w.group, name: 'Fay' }))
    value(w.run({ type: 'remove-person', group: w.group, id: fay }))
    expect(w.g().people.map((p) => p.name)).toEqual(['Amy', 'Bob', 'Cat', 'Dave', 'Eve'])
  })
})

describe('categories', () => {
  it('adds and renames with unique names; renaming drops the built-in key', () => {
    const w = world()
    expect(w.run({ type: 'add-category', group: w.group, name: 'food' })).toMatchObject({ error: 'duplicate-name' })
    const pets = w.id(w.run({ type: 'add-category', group: w.group, name: 'Pets' }))
    value(w.run({ type: 'rename-category', group: w.group, id: w.category('food'), name: 'Groceries' }))
    const names = w.g().categories.map((c) => [c.name, c.builtin])
    expect(names).toContainEqual(['Groceries', undefined])
    expect(names).toContainEqual(['Pets', undefined])
    expect(w.run({ type: 'rename-category', group: w.group, id: pets, name: 'groceries' })).toMatchObject({ error: 'duplicate-name' })
  })

  it('counts the built-in names in every language while the category keeps its built-in key', () => {
    const w = world()
    for (const name of ['Comida', ' food ', 'OTROS', 'viajes']) {
      expect(w.run({ type: 'add-category', group: w.group, name })).toMatchObject({ error: 'duplicate-name' })
    }
    const pets = w.id(w.run({ type: 'add-category', group: w.group, name: 'Pets' }))
    expect(w.run({ type: 'rename-category', group: w.group, id: pets, name: 'ocio' })).toMatchObject({ error: 'duplicate-name' })
    // A built-in category may take its own other-language name; that drops the key and frees the rest.
    value(w.run({ type: 'rename-category', group: w.group, id: w.category('food'), name: 'Comida' }))
    value(w.run({ type: 'add-category', group: w.group, name: 'Food' }))
    expect(w.run({ type: 'add-category', group: w.group, name: 'comida' })).toMatchObject({ error: 'duplicate-name' })
  })

  it('never renames or deletes Other', () => {
    const w = world()
    const other = w.category('other')
    expect(w.run({ type: 'rename-category', group: w.group, id: other, name: 'Misc' })).toMatchObject({ error: 'category-locked' })
    expect(w.run({ type: 'delete-category', group: w.group, id: other })).toMatchObject({ error: 'category-locked' })
  })

  it('deleting a category moves its expenses and series templates to Other', () => {
    const w = world()
    const food = w.category('food')
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300) }))
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '2026-03-20' }), repeat: { every: 'week' } }))
    value(w.run({ type: 'delete-category', group: w.group, id: food }))
    const other = w.category('other')
    expect(w.g().categories.some((c) => c.id === food)).toBe(false)
    expect(w.g().expenses.map((e) => e.category)).toEqual([other, other, other])
    expect(w.g().series[0].template.category).toBe(other)
  })
})

describe('expenses', () => {
  it('stores a valid expense, dropping zero payers and zero exact shares and the rate in the home currency', () => {
    const w = world()
    const id = w.id(
      w.run({
        type: 'add-expense',
        group: w.group,
        expense: w.expense(300, {
          description: '  Taxi ',
          rate: 2_000_000,
          payers: [
            { person: w.amy, amount: 300 },
            { person: w.bob, amount: 0 },
          ],
          split: { kind: 'exact', values: [{ person: w.amy, value: 100 }, { person: w.bob, value: 200 }, { person: w.cat, value: 0 }] },
        }),
      }),
    )
    const stored = w.g().expenses.find((e) => e.id === id)!
    expect(stored.description).toBe('Taxi')
    expect(stored).not.toHaveProperty('rate')
    expect(stored.payers).toEqual([{ person: w.amy, amount: 300 }])
    expect(stored.split).toEqual({ kind: 'exact', values: [{ person: w.amy, value: 100 }, { person: w.bob, value: 200 }] })
    expect(value(groupBalances(w.g())).map((s) => s.amount)).toEqual([200, -200, 0])
  })

  it.each<[string, (w: ReturnType<typeof world>) => ExpenseFields, object]>([
    ['blank description', (w) => w.expense(300, { description: ' ' }), { error: 'missing-description' }],
    ['bad date', (w) => w.expense(300, { date: '2026-13-01' }), { error: 'invalid-date' }],
    ['unknown category', (w) => w.expense(300, { category: 'nope' }), { error: 'unknown-category' }],
    ['currency not in the list', (w) => w.expense(300, { currency: 'JPY' as never }), { error: 'invalid-currency' }],
    ['zero amount', (w) => w.expense(0), { error: 'invalid-amount' }],
    ['foreign without rate', (w) => w.expense(300, { currency: 'EUR' }), { error: 'missing-rate' }],
    ['foreign with zero rate', (w) => w.expense(300, { currency: 'EUR', rate: 0 }), { error: 'invalid-rate' }],
    ['unknown person', (w) => w.expense(300, { split: { kind: 'even', people: ['ghost'] } }), { error: 'unknown-person' }],
    [
      'payers not adding up',
      (w) => w.expense(300, { payers: [{ person: w.amy, amount: 200 }] }),
      { error: 'payers-sum-mismatch' },
    ],
    [
      'percentages not adding to 100',
      (w) => w.expense(300, { split: { kind: 'percent', values: [{ person: w.amy, value: 50_00 }, { person: w.bob, value: 40_00 }] } }),
      { error: 'sum-mismatch' },
    ],
    [
      'bad part',
      (w) => w.expense(300, { split: { kind: 'parts', values: [{ person: w.amy, value: 1 }, { person: w.bob, value: 0 }] } }),
      { error: 'invalid-value', at: 1 },
    ],
    [
      'receipt total not matching the amount',
      (w) =>
        w.expense(300, {
          split: { kind: 'receipt', receipt: { lines: [{ name: 'Tea', price: 250, sharers: [w.amy] }], tax: 0, tip: 0 } },
        }),
      { error: 'amount-mismatch' },
    ],
    [
      'receipt line without people',
      (w) =>
        w.expense(300, { split: { kind: 'receipt', receipt: { lines: [{ name: 'Tea', price: 300, sharers: [] }], tax: 0, tip: 0 } } }),
      { error: 'no-people', at: 0 },
    ],
  ])('refuses %s', (_, make, error) => {
    const w = world()
    expect(w.run({ type: 'add-expense', group: w.group, expense: make(w) })).toMatchObject({ ok: false, ...error })
  })

  it('stores a receipt and a foreign expense with its rate', () => {
    const w = world()
    const receipt = w.expense(330, {
      split: {
        kind: 'receipt',
        receipt: { lines: [{ name: ' Tea ', price: 300, sharers: [w.amy, w.bob] }], tax: 10, tip: 20 },
      },
    })
    value(w.run({ type: 'add-expense', group: w.group, expense: receipt }))
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(1000, { currency: 'EUR', rate: 1_500_000 }) }))
    const [first, second] = w.g().expenses
    expect(first.split.kind === 'receipt' && first.split.receipt.lines[0].name).toBe('Tea')
    expect(second.rate).toBe(1_500_000)
    // Receipt: 165 each for Amy and Bob. 10.00 EUR at 1.5: shares 3.34/3.33/3.33 EUR -> 5.02/4.99/4.99 USD.
    expect(value(groupBalances(w.g())).map((s) => s.amount)).toEqual([330 + 1500 - 165 - 502, -165 - 499, -499])
  })

  it('edits and deletes a plain expense', () => {
    const w = world()
    const id = w.id(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300) }))
    value(w.run({ type: 'edit-expense', group: w.group, id, expense: w.expense(600, { description: 'Lunch' }) }))
    expect(w.g().expenses).toMatchObject([{ id, amount: 600, description: 'Lunch' }])
    expect(w.run({ type: 'edit-expense', group: w.group, id, expense: w.expense(-1) })).toMatchObject({ error: 'invalid-amount' })
    value(w.run({ type: 'delete-expense', group: w.group, id }))
    expect(w.g().expenses).toEqual([])
    expect(w.run({ type: 'delete-expense', group: w.group, id })).toMatchObject({ error: 'unknown-expense' })
  })
})

describe('repeating expenses', () => {
  const dates = (w: ReturnType<typeof world>) => w.g().expenses.map((e) => e.date)

  it('creates the copies due up to today at once, clamping month ends', () => {
    const w = world('2026-04-30')
    const series = w.id(
      w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '2026-01-31' }), repeat: { every: 'month' } }),
    )
    expect(dates(w)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
    expect(w.g().expenses.every((e) => e.series === series && e.id === `${series}:${e.date}`)).toBe(true)
  })

  it('stops at until and starts nothing in the future', () => {
    const w = world('2026-03-31')
    value(
      w.run({
        type: 'add-expense',
        group: w.group,
        expense: w.expense(300, { date: '2026-03-01' }),
        repeat: { every: 'week', until: '2026-03-15' },
      }),
    )
    expect(dates(w)).toEqual(['2026-03-01', '2026-03-08', '2026-03-15'])
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '2026-05-01' }), repeat: { every: 'week' } }))
    expect(w.g().series).toHaveLength(2)
    expect(dates(w)).toHaveLength(3)
    expect(
      w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week', until: '2026-02-01' } }),
    ).toMatchObject({ error: 'invalid-until' })
  })

  it('adds copies when the day changes, and skips dates after someone left', () => {
    const w = world('2026-03-01')
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    value(w.run({ type: 'set-left', group: w.group, id: w.cat, date: '2026-03-08' }))
    const later = regenerate(w.data(), '2026-03-22')
    expect(later.groups[0].expenses.map((e) => e.date)).toEqual(['2026-03-01', '2026-03-08'])
    expect(regenerate(later, '2026-03-22')).toBe(later)
  })

  it('edits one copy alone: detached and never re-created', () => {
    const w = world('2026-03-22')
    const series = w.id(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    const copy = `${series}:2026-03-08`
    expect(w.run({ type: 'edit-expense', group: w.group, id: copy, expense: w.expense(600) })).toMatchObject({ error: 'missing-scope' })
    value(w.run({ type: 'edit-expense', group: w.group, id: copy, expense: w.expense(600, { date: '2026-03-09' }), scope: 'this' }))
    const edited = w.g().expenses.find((e) => e.id === copy)!
    expect(edited).toMatchObject({ amount: 600, date: '2026-03-09' })
    expect(edited).not.toHaveProperty('series')
    expect(w.g().series[0].skipped).toEqual(['2026-03-08'])
    const again = regenerate(w.data(), '2026-03-29')
    expect(again.groups[0].expenses.map((e) => [e.date, e.amount])).toEqual([
      ['2026-03-01', 300],
      ['2026-03-09', 600],
      ['2026-03-15', 300],
      ['2026-03-22', 300],
      ['2026-03-29', 300],
    ])
  })

  it('deletes one copy alone and it is not re-created', () => {
    const w = world('2026-03-22')
    const series = w.id(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    value(w.run({ type: 'delete-expense', group: w.group, id: `${series}:2026-03-15`, scope: 'this' }))
    expect(dates(w)).toEqual(['2026-03-01', '2026-03-08', '2026-03-22'])
    expect(regenerate(w.data(), '2026-03-22')).toBe(w.data())
  })

  it('edits this and later: ends the old series and starts a new one with the changes', () => {
    const w = world('2026-03-22')
    const old = w.id(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    const next = w.id(
      w.run({
        type: 'edit-expense',
        group: w.group,
        id: `${old}:2026-03-15`,
        expense: w.expense(900, { date: '2026-03-15' }),
        scope: 'this-and-later',
      }),
    )
    expect(w.g().series.map((s) => [s.id, s.template.date, s.until, s.every])).toEqual([
      [old, '2026-03-01', '2026-03-14', 'week'],
      [next, '2026-03-15', undefined, 'week'],
    ])
    expect(w.g().expenses.map((e) => [e.date, e.amount, e.series])).toEqual([
      ['2026-03-01', 300, old],
      ['2026-03-08', 300, old],
      ['2026-03-15', 900, next],
      ['2026-03-22', 900, next],
    ])
  })

  it('deletes this and later; from the first copy the series is gone', () => {
    const w = world('2026-03-22')
    const old = w.id(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    value(w.run({ type: 'delete-expense', group: w.group, id: `${old}:2026-03-15`, scope: 'this-and-later' }))
    expect(dates(w)).toEqual(['2026-03-01', '2026-03-08'])
    expect(w.g().series[0].until).toBe('2026-03-14')
    value(w.run({ type: 'delete-expense', group: w.group, id: `${old}:2026-03-01`, scope: 'this-and-later' }))
    expect(w.g().series).toEqual([])
    expect(w.g().expenses).toEqual([])
  })

  it('edits this and later without duplicating copies edited alone or reviving deleted ones', () => {
    const w = world('2026-03-31')
    const old = w.id(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    value(w.run({ type: 'edit-expense', group: w.group, id: `${old}:2026-03-15`, expense: w.expense(150, { date: '2026-03-15' }), scope: 'this' }))
    value(w.run({ type: 'delete-expense', group: w.group, id: `${old}:2026-03-22`, scope: 'this' }))
    const next = w.id(
      w.run({
        type: 'edit-expense',
        group: w.group,
        id: `${old}:2026-03-08`,
        expense: w.expense(200, { date: '2026-03-08' }),
        scope: 'this-and-later',
      }),
    )
    expect(w.g().expenses.map((e) => [e.date, e.amount]).sort()).toEqual([
      ['2026-03-01', 300],
      ['2026-03-08', 200],
      ['2026-03-15', 150],
      ['2026-03-29', 200],
    ])
    expect(w.g().series.find((s) => s.id === next)!.skipped).toEqual(['2026-03-15', '2026-03-22'])
    expect(regenerate(w.data(), '2026-03-31')).toBe(w.data())
  })

  it('deletes this and later including later copies edited alone, keeping earlier ones', () => {
    const w = world('2026-03-31')
    const old = w.id(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    value(w.run({ type: 'edit-expense', group: w.group, id: `${old}:2026-03-08`, expense: w.expense(80, { date: '2026-03-08' }), scope: 'this' }))
    value(w.run({ type: 'edit-expense', group: w.group, id: `${old}:2026-03-22`, expense: w.expense(150, { date: '2026-03-23' }), scope: 'this' }))
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(999, { date: '2026-03-25' }) }))
    value(w.run({ type: 'delete-expense', group: w.group, id: `${old}:2026-03-15`, scope: 'this-and-later' }))
    expect(w.g().expenses.map((e) => [e.date, e.amount])).toEqual([
      ['2026-03-01', 300],
      ['2026-03-08', 80],
      ['2026-03-25', 999],
    ])
  })

  it('refuses dates with a year outside 1900–2100', () => {
    const w = world('2026-03-31')
    expect(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '0226-01-05' }), repeat: { every: 'week' } })).toMatchObject({
      error: 'invalid-date',
    })
    expect(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '2101-01-01' }) })).toMatchObject({ error: 'invalid-date' })
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300, { date: '1900-01-01' }) }))
    expect(
      w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week', until: '2101-01-01' } }),
    ).toMatchObject({ error: 'invalid-until' })
    const payment = { from: w.bob, to: w.amy, amount: 100, date: '1899-12-31' }
    expect(w.run({ type: 'add-payment', group: w.group, payment })).toMatchObject({ error: 'invalid-date' })
    expect(w.run({ type: 'set-left', group: w.group, id: w.cat, date: '2200-01-01' })).toMatchObject({ error: 'invalid-date' })
    const g = w.g()
    const imported = { ...g, name: 'Old', people: g.people.map((p, i) => (i === 2 ? { ...p, left: '0226-01-05' } : p)) }
    expect(w.run({ type: 'import-group', group: imported, mode: 'add' })).toMatchObject({ error: 'invalid-date', list: 'people', at: 2 })
  })

  it('removes copies whose series is gone and rebuilds changed ones from the template', () => {
    const w = world('2026-03-08')
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    const g = w.g()
    const tampered: Data = { groups: [{ ...g, expenses: g.expenses.map((e) => ({ ...e, amount: 1 })) }] }
    expect(regenerate(tampered, '2026-03-08').groups[0].expenses.map((e) => e.amount)).toEqual([300, 300])
    const orphaned: Data = { groups: [{ ...g, series: [] }] }
    expect(regenerate(orphaned, '2026-03-08').groups[0].expenses).toEqual([])
  })
})

describe('payments', () => {
  it('adds, edits and deletes, refusing invalid ones', () => {
    const w = world()
    const payment = { from: w.bob, to: w.amy, amount: 500, date: '2026-03-02' }
    expect(w.run({ type: 'add-payment', group: w.group, payment: { ...payment, to: w.bob } })).toMatchObject({ error: 'same-person' })
    expect(w.run({ type: 'add-payment', group: w.group, payment: { ...payment, amount: 0 } })).toMatchObject({ error: 'invalid-amount' })
    expect(w.run({ type: 'add-payment', group: w.group, payment: { ...payment, date: 'soon' } })).toMatchObject({ error: 'invalid-date' })
    expect(w.run({ type: 'add-payment', group: w.group, payment: { ...payment, from: 'x' } })).toMatchObject({ error: 'unknown-person' })
    const id = w.id(w.run({ type: 'add-payment', group: w.group, payment }))
    value(w.run({ type: 'edit-payment', group: w.group, id, payment: { ...payment, amount: 700 } }))
    expect(w.g().payments).toEqual([{ ...payment, amount: 700, id }])
    expect(value(groupBalances(w.g())).map((s) => s.amount)).toEqual([-700, 700, 0])
    value(w.run({ type: 'delete-payment', group: w.group, id }))
    expect(w.g().payments).toEqual([])
    expect(w.run({ type: 'delete-payment', group: w.group, id })).toMatchObject({ error: 'unknown-payment' })
  })
})

describe('ids', () => {
  it('sort in creation order as plain strings, even within one millisecond', () => {
    let time = 1_700_000_000_000
    const next = idMaker(() => time)
    const ids = [next(), next(), next()]
    time += 1
    ids.push(next())
    time -= 5 // clock going back
    ids.push(next())
    expect([...ids].sort()).toEqual(ids)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('loading backups', () => {
  /** "Trip" with a weekly series (four copies by 03-22), a payment, and a plain expense paid by two. */
  function filled() {
    const w = world('2026-03-22')
    value(w.run({ type: 'add-expense', group: w.group, expense: w.expense(300), repeat: { every: 'week' } }))
    value(w.run({ type: 'add-payment', group: w.group, payment: { from: w.bob, to: w.amy, amount: 100, date: '2026-03-02' } }))
    const split = w.expense(900, {
      description: 'Hotel',
      payers: [
        { person: w.amy, amount: 400 },
        { person: w.bob, amount: 500 },
      ],
    })
    value(w.run({ type: 'add-expense', group: w.group, expense: split }))
    return w
  }
  const ids = (g: Group) => [g.id, ...LISTS.flatMap((key) => (g[key] as { id: Id }[]).map((e) => e.id))]

  it('adds a group with fresh ids, keeping creation order, references and repeat copies', () => {
    const w = filled()
    const old = w.g()
    const applied = value(w.run({ type: 'import-group', group: { ...old, name: 'Beach' }, mode: 'add' }))
    const copy = applied.data.groups.find((g) => g.id === applied.value)!
    expect(applied.log).toEqual({ code: 'import-group', params: { name: 'Beach', mode: 'add' } })
    expect(ids(copy).filter((id) => ids(old).includes(id))).toEqual([])
    expect(copy.people.map((p) => p.name)).toEqual(['Amy', 'Bob', 'Cat'])
    expect(copy.categories.map((c) => c.builtin)).toEqual(['food', 'travel', 'housing', 'fun', 'other'])
    // Same expenses in the same order; copies are `<new series>:<date>` and nothing is regenerated twice.
    expect(copy.expenses.map((e) => [e.description, e.date, e.amount])).toEqual(old.expenses.map((e) => [e.description, e.date, e.amount]))
    expect(copy.expenses.filter((e) => e.series).every((e) => e.id === `${copy.series[0].id}:${e.date}`)).toBe(true)
    expect(value(groupBalances(copy))).toEqual(value(groupBalances(old)).map((s) => ({ ...s, person: { ...s.person, id: copy.people.find((p) => p.name === s.person.name)!.id } })))
  })

  it('on a name clash refuses `add`, names `keep-both` "Name (2)", "Name (3)"…, and `replace` drops the old one', () => {
    const w = filled()
    const old = w.g()
    expect(w.run({ type: 'import-group', group: { ...old, name: ' TRIP ' }, mode: 'add' })).toMatchObject({ error: 'duplicate-name' })
    value(w.run({ type: 'import-group', group: old, mode: 'keep-both' }))
    const third = value(w.run({ type: 'import-group', group: old, mode: 'keep-both' }))
    expect(third.log.params).toEqual({ name: 'Trip (3)', mode: 'keep-both' })
    expect(w.data().groups.map((g) => g.name)).toEqual(['Trip', 'Trip (2)', 'Trip (3)'])
    const replaced = value(w.run({ type: 'import-group', group: { ...old, name: 'trip (2)' }, mode: 'replace' }))
    expect(replaced.log.params).toEqual({ name: 'trip (2)', mode: 'replace' })
    expect(w.data().groups.map((g) => g.name)).toEqual(['Trip', 'Trip (3)', 'trip (2)'])
  })

  it('replaces all groups, ids kept', () => {
    const w = filled()
    const backup = w.data().groups
    value(w.run({ type: 'create-group', name: 'House', currency: 'EUR' }))
    const applied = value(w.run({ type: 'replace-all', groups: backup }))
    expect(applied.log).toEqual({ code: 'replace-all', params: { groups: 1 } })
    expect(w.data().groups).toEqual(backup)
    expect(value(w.run({ type: 'replace-all', groups: [] })).data).toEqual({ groups: [] })
  })

  it('refuses damaged groups through the action rules, saying which group and entity, and changes nothing', () => {
    const w = filled()
    const g = w.g()
    const hotel = g.expenses.findIndex((e) => e.description === 'Hotel')
    const payers = g.expenses.map((e, i) => (i === hotel ? { ...e, payers: [{ person: w.amy, amount: 400 }] } : e))
    const before = w.data()
    expect(w.run({ type: 'replace-all', groups: [{ ...g, expenses: payers }] })).toMatchObject({
      error: 'payers-sum-mismatch',
      group: 0,
      list: 'expenses',
      at: hotel,
    })
    expect(w.run({ type: 'import-group', group: { ...g, payments: [{ ...g.payments[0], to: w.bob }] }, mode: 'keep-both' })).toMatchObject({
      error: 'same-person',
      list: 'payments',
      at: 0,
    })
    expect(w.run({ type: 'import-group', group: { ...g, people: [...g.people, { id: 'x', name: 'amy' }] }, mode: 'keep-both' })).toMatchObject({
      error: 'duplicate-name',
      list: 'people',
      at: 3,
    })
    expect(w.run({ type: 'replace-all', groups: [g, { ...g, name: 'Other' }] })).toMatchObject({ error: 'invalid-backup', group: 1 })
    expect(w.run({ type: 'replace-all', groups: [g, { ...g, id: 'new', name: 'trip' }] })).toMatchObject({ error: 'duplicate-name', group: 1 })
    expect(w.run({ type: 'import-group', group: { ...g, expenses: 'none' } as never, mode: 'add' })).toMatchObject({ error: 'invalid-backup' })
    expect(w.run({ type: 'replace-all', groups: 'none' as never })).toMatchObject({ error: 'invalid-backup' })
    expect(w.data()).toBe(before)
  })
})

describe('loaded groups are stored clean', () => {
  it('keeps only checked values: normalised names, no zero payers or shares, no home rate, no unknown keys', () => {
    const w = world()
    const g = w.g()
    const dirty = {
      ...g,
      name: '  Beach   house ',
      extra: 'x'.repeat(100),
      people: g.people.map((p, i) => (i === 0 ? { ...p, name: '  Ann  ', junk: 1 } : p)),
      categories: g.categories.map((c) => ({ ...c, junk: 1 })),
      expenses: [
        {
          ...w.expense(900, {
            rate: 2_000_000,
            payers: [
              { person: w.amy, amount: 900 },
              { person: w.bob, amount: 0 },
            ],
            split: {
              kind: 'exact',
              values: [
                { person: w.amy, value: 900 },
                { person: w.cat, value: 0 },
              ],
            },
          }),
          description: '  Dinner ',
          id: 'e1',
          junk: { big: true },
        },
      ],
      payments: [{ id: 'p1', from: w.bob, to: w.amy, amount: 100, date: '2026-03-02', junk: 1 }],
    } as unknown as Group
    for (const action of [
      { type: 'replace-all', groups: [dirty] },
      { type: 'import-group', group: dirty, mode: 'add' },
    ] satisfies DataAction[]) {
      const loaded = value(applyAction({ groups: [] }, action, { today: '2026-03-31', newId: (() => { let k = 0; return () => `n${String(++k).padStart(4, '0')}` })() })).data.groups[0]
      expect(loaded.name).toBe('Beach house')
      expect(Object.keys(loaded).sort()).toEqual(['categories', 'currency', 'expenses', 'id', 'name', 'payments', 'people', 'series'])
      expect(loaded.people.map((p) => p.name)).toEqual(['Ann', 'Bob', 'Cat'])
      expect(loaded.people.every((p) => Object.keys(p).every((k) => ['id', 'name', 'left'].includes(k)))).toBe(true)
      expect(loaded.categories.every((c) => !('junk' in c))).toBe(true)
      const [e] = loaded.expenses
      expect(e).toEqual({ ...w.expense(900), description: 'Dinner', id: e.id, category: e.category, payers: [{ person: e.payers[0].person, amount: 900 }], split: { kind: 'exact', values: [{ person: e.payers[0].person, value: 900 }] } })
      expect(loaded.payments[0]).toEqual({ id: loaded.payments[0].id, from: loaded.payments[0].from, to: loaded.payments[0].to, amount: 100, date: '2026-03-02' })
    }
  })
})

import { describe, expect, it } from 'vitest'
import { applyAction, type DataAction } from './actions'
import { BACKUP_VERSION, backupText, fileName, readBackup } from './backup'
import type { Data, Group } from './model'

/** "Trip" with Amy and Bob and one dinner Amy paid. */
function trip(): Group {
  let data: Data = { groups: [] }
  let n = 0
  const run = (action: DataAction) => {
    const result = applyAction(data, action, { today: '2026-03-31', newId: () => `id${String(++n).padStart(4, '0')}` })
    if (!result.ok) throw new Error(result.error)
    data = result.value.data
    return result.value.value!
  }
  const g = run({ type: 'create-group', name: 'Trip', currency: 'USD' })
  const amy = run({ type: 'add-person', group: g, name: 'Amy' })
  const bob = run({ type: 'add-person', group: g, name: 'Bob' })
  const food = data.groups[0].categories[0].id
  run({
    type: 'add-expense',
    group: g,
    expense: {
      description: 'Dinner',
      date: '2026-03-01',
      category: food,
      amount: 900,
      currency: 'USD',
      payers: [{ person: amy, amount: 900 }],
      split: { kind: 'even', people: [amy, bob] },
    },
  })
  return data.groups[0]
}

const now = new Date('2026-12-08T10:00:00Z')

describe('backup files', () => {
  it('hold an app marker, version, export time and the groups only; they read back as written', () => {
    const g = trip()
    const parsed = JSON.parse(backupText([g], 'all', now))
    expect(Object.keys(parsed)).toEqual(['app', 'version', 'exported', 'kind', 'data'])
    expect(parsed).toMatchObject({ app: 'tab', version: BACKUP_VERSION, exported: '2026-12-08T10:00:00.000Z', kind: 'all', data: { groups: [g] } })
    expect(readBackup(backupText([g], 'all', now))).toEqual({ ok: true, kind: 'all', groups: [g] })
    expect(readBackup(backupText([g], 'group', now))).toEqual({ ok: true, kind: 'group', groups: [g] })
    expect(readBackup(backupText([], 'all', now))).toEqual({ ok: true, kind: 'all', groups: [] })
  })

  it('are named by date, and by a cleaned group name for one group', () => {
    expect(fileName(undefined, '2026-12-08', 'json')).toBe('tab-backup-2026-12-08.json')
    expect(fileName('Viaje a Córdoba / 2026: "¿sí?"', '2026-12-08', 'json')).toBe('tab-viaje-a-cordoba-2026-si-2026-12-08.json')
    expect(fileName('東京', '2026-12-08', 'csv')).toBe('tab-group-2026-12-08.csv')
  })

  it('refuse what is not a readable Tab backup, saying why', () => {
    const g = trip()
    const file = (extra: object) => JSON.stringify({ ...JSON.parse(backupText([g], 'all', now)), ...extra })
    expect(readBackup('{"app": "tab", ')).toEqual({ ok: false, error: 'not-json' })
    expect(readBackup('[1, 2]')).toEqual({ ok: false, error: 'not-backup' })
    expect(readBackup(file({ app: 'other' }))).toEqual({ ok: false, error: 'not-backup' })
    expect(readBackup(file({ version: '1' }))).toEqual({ ok: false, error: 'not-backup' })
    expect(readBackup(file({ version: BACKUP_VERSION + 1 }))).toEqual({ ok: false, error: 'newer-version' })
    expect(readBackup(file({ kind: 'some' }))).toEqual({ ok: false, error: 'invalid-content' })
    expect(readBackup(file({ data: { groups: {} } }))).toEqual({ ok: false, error: 'invalid-content' })
    expect(readBackup(file({ kind: 'group', data: { groups: [g, { ...g, id: 'x', name: 'Two' }] } }))).toEqual({ ok: false, error: 'invalid-content' })
  })

  it('refuse damaged content, naming the group and the entity', () => {
    const g = trip()
    const payers = { ...g, expenses: [{ ...g.expenses[0], payers: [{ person: g.people[0].id, amount: 800 }] }] }
    expect(readBackup(backupText([payers], 'group', now))).toEqual({
      ok: false,
      error: 'invalid-content',
      reason: 'payers-sum-mismatch',
      group: 'Trip',
      list: 'expenses',
      item: 'Dinner',
    })
    const unknown = { ...g, payments: [{ id: 'p', from: g.people[0].id, to: 'nobody', amount: 5, date: '2026-03-01' }] }
    expect(readBackup(backupText([unknown], 'group', now))).toEqual({ ok: false, error: 'invalid-content', reason: 'invalid-backup', group: 'Trip' })
    const payment = { ...g, payments: [{ id: 'p', from: g.people[0].id, to: g.people[0].id, amount: 5, date: '2026-03-01' }] }
    expect(readBackup(backupText([payment], 'all', now))).toMatchObject({ reason: 'same-person', list: 'payments', item: '1' })
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKUP_KEY,
  DATA_KEY,
  HISTORY_LIMIT,
  RECOVERED_KEY,
  SETTINGS_KEY,
  UNDO_LIMIT,
  connect,
  createStore,
  selectedGroup,
  type DispatchResult,
  type Store,
} from './store'
import type { ExpenseFields, Group } from './model'

class MemoryStorage {
  items = new Map<string, string>()
  full = false
  /** Total characters allowed across all keys, like the browser's quota. */
  limit = Infinity
  getItem(key: string) {
    return this.items.get(key) ?? null
  }
  setItem(key: string, value: string) {
    const others = [...this.items].reduce((n, [k, v]) => (k === key ? n : n + k.length + v.length), 0)
    if (this.full || others + key.length + value.length > this.limit) throw new Error('QuotaExceededError')
    this.items.set(key, value)
  }
  size() {
    return [...this.items].reduce((n, [k, v]) => n + k.length + v.length, 0)
  }
}

/** A clock that starts at noon on the given local date. */
function clock(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  let time = new Date(y, m - 1, d, 12)
  return {
    now: () => time,
    set(next: string) {
      const [ny, nm, nd] = next.split('-').map(Number)
      time = new Date(ny, nm - 1, nd, 12)
    },
  }
}

const id = (result: DispatchResult): string => {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error}`)
  return result.value!
}
const group = (store: Store): Group => store.getState().data.groups[0]

/** Creates "Trip" with Amy and Bob; returns their ids. */
function seed(store: Store) {
  const g = id(store.dispatch({ type: 'create-group', name: 'Trip', currency: 'USD' }))
  const amy = id(store.dispatch({ type: 'add-person', group: g, name: 'Amy' }))
  const bob = id(store.dispatch({ type: 'add-person', group: g, name: 'Bob' }))
  const expense = (amount: number, date = '2026-03-01'): ExpenseFields => ({
    description: 'Rent',
    date,
    category: group(store).categories[0].id,
    amount,
    currency: 'USD',
    payers: [{ person: amy, amount }],
    split: { kind: 'even', people: [amy, bob] },
  })
  return { g, amy, bob, expense }
}

describe('saving', () => {
  it('restores data, undo, redo and history after a reload', () => {
    const storage = new MemoryStorage()
    const time = clock('2026-03-10')
    const first = createStore({ storage, now: time.now })
    const { g, expense } = seed(first)
    id(first.dispatch({ type: 'add-expense', group: g, expense: expense(1000) }))
    first.dispatch({ type: 'undo' })

    const second = createStore({ storage, now: time.now })
    expect(second.getState().data).toEqual(first.getState().data)
    expect(second.getState().history).toEqual(first.getState().history)
    expect(second.getState().redo).toMatchObject({ code: 'add-expense', params: { description: 'Rent', amount: 1000 } })
    expect(second.dispatch({ type: 'redo' })).toEqual({ ok: true })
    expect(group(second).expenses).toHaveLength(1)

    const third = createStore({ storage, now: time.now })
    expect(group(third).expenses).toHaveLength(1)
    third.dispatch({ type: 'undo' })
    third.dispatch({ type: 'undo' })
    expect(group(third).people.map((p) => p.name)).toEqual(['Amy'])
    expect(JSON.parse(storage.getItem(DATA_KEY)!).version).toBe(1)
  })

  it.each([
    ['unreadable JSON', '{"version":1,'],
    ['a newer schema version', JSON.stringify({ version: 2, data: { groups: [] }, undo: [], redo: [], history: [] })],
    [
      'an expense naming an unknown person',
      (() => {
        const storage = new MemoryStorage()
        const store = createStore({ storage })
        const { g, expense } = seed(store)
        store.dispatch({ type: 'add-expense', group: g, expense: expense(500) })
        return storage.getItem(DATA_KEY)!.replace(/"people":\[\{[^\]]*\]/, '"people":[]')
      })(),
    ],
  ])('starts empty from %s, keeps the raw text under a new key and says so', (_, raw) => {
    const storage = new MemoryStorage()
    const time = clock('2026-03-10')
    const at = time.now().getTime()
    storage.items.set(DATA_KEY, raw)
    const store = createStore({ storage, now: time.now })
    expect(store.getState().data.groups).toEqual([])
    const key = `${BACKUP_KEY}:${at}`
    expect(store.getState().recovered).toEqual({ key, time: at, text: raw })
    expect(storage.getItem(key)).toBe(raw)
    id(store.dispatch({ type: 'create-group', name: 'New', currency: 'EUR' }))
    expect(storage.getItem(key)).toBe(raw)
  })

  it('keeps the notice across reloads until dismissed, without making more copies', () => {
    const storage = new MemoryStorage()
    const time = clock('2026-03-10')
    const at = time.now().getTime()
    const key = `${BACKUP_KEY}:${at}`
    storage.items.set(DATA_KEY, 'broken')
    createStore({ storage, now: time.now })
    const kept = () => [...storage.items.keys()].filter((k) => k.startsWith(`${BACKUP_KEY}:`))
    const reloaded = createStore({ storage, now: time.now })
    expect(reloaded.getState().recovered).toEqual({ key, time: at, text: 'broken' })
    expect(kept()).toEqual([key])
    expect(reloaded.dispatch({ type: 'dismiss-recovered' })).toEqual({ ok: true })
    expect(reloaded.getState().recovered).toBeUndefined()
    expect(reloaded.getState().history).toEqual([])
    expect(createStore({ storage, now: time.now }).getState()).not.toHaveProperty('recovered')
    expect(storage.getItem(key)).toBe('broken')

    // Another bad load in the same millisecond never overwrites the earlier copy.
    storage.items.set(DATA_KEY, 'broken again')
    expect(createStore({ storage, now: time.now }).getState().recovered).toMatchObject({ key: `${key}-2`, text: 'broken again' })
    expect(storage.getItem(key)).toBe('broken')
  })

  it('when the copy cannot be written, keeps the raw text in place and refuses to save over it until dismissed', () => {
    const storage = new MemoryStorage()
    storage.items.set(DATA_KEY, 'broken')
    storage.full = true
    const store = createStore({ storage })
    expect(store.getState().recovered).toMatchObject({ key: DATA_KEY, text: 'broken' })
    storage.full = false
    expect(store.dispatch({ type: 'create-group', name: 'New', currency: 'EUR' })).toEqual({ ok: false, error: 'save-failed' })
    expect(storage.getItem(DATA_KEY)).toBe('broken')
    store.dispatch({ type: 'dismiss-recovered' })
    id(store.dispatch({ type: 'add-person', group: group(store).id, name: 'Amy' }))
    expect(group(createStore({ storage })).people.map((p) => p.name)).toEqual(['Amy'])
  })

  it('drops the oldest redo, then undo steps, then history to fit the quota, saving the data first', () => {
    const storage = new MemoryStorage()
    const store = createStore({ storage })
    const g = id(store.dispatch({ type: 'create-group', name: 'Trip', currency: 'USD' }))
    for (let i = 0; i < 20; i++) id(store.dispatch({ type: 'add-person', group: g, name: `Person ${i} ${'x'.repeat(200)}` }))
    store.dispatch({ type: 'undo' })
    store.dispatch({ type: 'undo' })
    storage.limit = storage.size() - 2000
    // Deleting the group keeps it whole in the undo step; with less room than before, older steps must go.
    expect(store.dispatch({ type: 'delete-group', group: g })).toEqual({ ok: true })
    const state = store.getState()
    expect(state.data.groups).toEqual([])
    expect(state.undo).toMatchObject({ code: 'delete-group' })
    expect(state.redo).toBeUndefined()
    const saved = JSON.parse(storage.getItem(DATA_KEY)!)
    expect(saved.undo.length).toBeLessThan(20)
    expect(saved.undo[0].code).toBe('add-person')
    expect(saved.undo.at(-1).code).toBe('delete-group')
    expect(saved.redo).toEqual([])
    expect(createStore({ storage }).getState()).toEqual(state)
    expect(store.dispatch({ type: 'undo' })).toEqual({ ok: true })
    expect(group(store).people).toHaveLength(18)
    expect(JSON.parse(storage.getItem(DATA_KEY)!).data.groups[0].people).toHaveLength(18)

    // When even the data alone does not fit: save-failed, change kept in memory.
    storage.limit = storage.size()
    expect(store.dispatch({ type: 'rename-group', group: g, name: 'y'.repeat(100_000) })).toEqual({ ok: false, error: 'save-failed' })
    expect(group(store).name).toBe('y'.repeat(100_000))
  })

  it('reports a failed write and keeps the change in memory', () => {
    const storage = new MemoryStorage()
    const store = createStore({ storage })
    const { g } = seed(store)
    storage.full = true
    expect(store.dispatch({ type: 'add-person', group: g, name: 'Cat' })).toEqual({ ok: false, error: 'save-failed' })
    expect(group(store).people.map((p) => p.name)).toEqual(['Amy', 'Bob', 'Cat'])
    expect(store.dispatch({ type: 'set-theme', theme: 'dark' })).toEqual({ ok: false, error: 'save-failed' })
    expect(store.getState().settings.theme).toBe('dark')
    storage.full = false
    id(store.dispatch({ type: 'add-person', group: g, name: 'Dan' }))
    expect(group(createStore({ storage })).people.map((p) => p.name)).toEqual(['Amy', 'Bob', 'Cat', 'Dan'])
  })

  it('refuses invalid changes without saving anything', () => {
    const storage = new MemoryStorage()
    const store = createStore({ storage })
    const { g } = seed(store)
    const before = storage.getItem(DATA_KEY)
    expect(store.dispatch({ type: 'add-person', group: g, name: 'amy' })).toEqual({ ok: false, error: 'duplicate-name' })
    expect(storage.getItem(DATA_KEY)).toBe(before)
  })
})

describe('undo and redo', () => {
  it('undoes and redoes every change; a new change clears redo', () => {
    const store = createStore({ storage: new MemoryStorage() })
    const { g, amy } = seed(store)
    id(store.dispatch({ type: 'rename-person', group: g, id: amy, name: 'Ana' }))
    store.dispatch({ type: 'undo' })
    expect(group(store).people[0].name).toBe('Amy')
    store.dispatch({ type: 'redo' })
    expect(group(store).people[0].name).toBe('Ana')
    store.dispatch({ type: 'undo' })
    store.dispatch({ type: 'undo' })
    expect(store.getState().redo).toMatchObject({ code: 'add-person', params: { name: 'Bob' } })
    id(store.dispatch({ type: 'add-person', group: g, name: 'Cat' }))
    expect(store.getState().redo).toBeUndefined()
    expect(store.dispatch({ type: 'redo' })).toEqual({ ok: false, error: 'nothing-to-redo' })
  })

  it('restores a deleted group whole', () => {
    const store = createStore({ storage: new MemoryStorage() })
    const { g, expense } = seed(store)
    store.dispatch({ type: 'add-expense', group: g, expense: expense(400) })
    const before = store.getState().data
    store.dispatch({ type: 'delete-group', group: g })
    expect(store.getState().data.groups).toEqual([])
    store.dispatch({ type: 'undo' })
    expect(store.getState().data).toEqual(before)
  })

  it(`keeps ${UNDO_LIMIT} steps`, () => {
    const store = createStore({ storage: new MemoryStorage() })
    const g = id(store.dispatch({ type: 'create-group', name: 'Trip', currency: 'USD' }))
    for (let i = 0; i < UNDO_LIMIT + 5; i++) id(store.dispatch({ type: 'add-person', group: g, name: `P${i}` }))
    for (let i = 0; i < UNDO_LIMIT; i++) expect(store.dispatch({ type: 'undo' }).ok).toBe(true)
    expect(store.dispatch({ type: 'undo' })).toEqual({ ok: false, error: 'nothing-to-undo' })
    expect(group(store).people.map((p) => p.name)).toEqual(['P0', 'P1', 'P2', 'P3', 'P4'])
  })

  it('makes no step for a change that changes nothing', () => {
    const store = createStore({ storage: new MemoryStorage() })
    const { g } = seed(store)
    expect(store.dispatch({ type: 'rename-group', group: g, name: ' Trip ' })).toEqual({ ok: true })
    expect(store.getState().undo).toMatchObject({ code: 'add-person' })
  })
})

describe('history', () => {
  it('logs every change newest first with time, code and parameters, including undo and redo', () => {
    const time = clock('2026-03-10')
    const store = createStore({ storage: new MemoryStorage(), now: time.now })
    const { g } = seed(store)
    store.dispatch({ type: 'rename-group', group: g, name: 'Beach' })
    store.dispatch({ type: 'undo' })
    store.dispatch({ type: 'redo' })
    store.dispatch({ type: 'set-language', language: 'es' })
    const history = store.getState().history
    expect(history.map((h) => [h.code, h.params])).toEqual([
      ['redo', { action: 'rename-group', group: 'Trip', from: 'Trip', to: 'Beach' }],
      ['undo', { action: 'rename-group', group: 'Trip', from: 'Trip', to: 'Beach' }],
      ['rename-group', { group: 'Trip', from: 'Trip', to: 'Beach' }],
      ['add-person', { group: 'Trip', name: 'Bob' }],
      ['add-person', { group: 'Trip', name: 'Amy' }],
      ['create-group', { name: 'Trip', currency: 'USD' }],
    ])
    expect(history[0].time).toBe(time.now().getTime())
  })

  it(`keeps the latest ${HISTORY_LIMIT} entries`, () => {
    const store = createStore({ storage: new MemoryStorage() })
    const g = id(store.dispatch({ type: 'create-group', name: 'Trip', currency: 'USD' }))
    for (let i = 0; i < HISTORY_LIMIT + 4; i++) id(store.dispatch({ type: 'rename-group', group: g, name: `Trip ${i}` }))
    const history = store.getState().history
    expect(history).toHaveLength(HISTORY_LIMIT)
    expect(history[0].params.to).toBe(`Trip ${HISTORY_LIMIT + 3}`)
  })
})

describe('repeat copies over time', () => {
  it('adds copies when the day changes without an undo step or history entry, and undo/redo stay in step', () => {
    const storage = new MemoryStorage()
    const time = clock('2026-03-01')
    const store = createStore({ storage, now: time.now })
    const { g, expense } = seed(store)
    const series = id(store.dispatch({ type: 'add-expense', group: g, expense: expense(1000), repeat: { every: 'week' } }))
    id(store.dispatch({ type: 'add-person', group: g, name: 'Cat' }))
    const dates = () => group(store).expenses.map((e) => e.date)
    const steps = store.getState().history.length
    expect(dates()).toEqual(['2026-03-01'])

    time.set('2026-03-08')
    store.tick()
    expect(dates()).toEqual(['2026-03-01', '2026-03-08'])
    expect(store.getState().history).toHaveLength(steps)
    expect(store.getState().undo).toMatchObject({ code: 'add-person', params: { name: 'Cat' } })

    store.dispatch({ type: 'undo' })
    store.dispatch({ type: 'undo' })
    expect(group(store).series).toEqual([])
    expect(dates()).toEqual([])
    expect(store.getState().undo).toMatchObject({ code: 'add-person', params: { name: 'Bob' } })

    time.set('2026-03-15')
    store.tick()
    expect(dates()).toEqual([])
    store.dispatch({ type: 'redo' })
    expect(dates()).toEqual(['2026-03-01', '2026-03-08', '2026-03-15'])
    expect(group(store).expenses.every((e) => e.series === series)).toBe(true)
    store.dispatch({ type: 'redo' })
    expect(store.getState().redo).toBeUndefined()
    expect(group(store).people.map((p) => p.name)).toEqual(['Amy', 'Bob', 'Cat'])

    // After a reload on a later day: copies caught up, undo still reverts the whole series.
    time.set('2026-03-22')
    const reloaded = createStore({ storage, now: time.now })
    expect(group(reloaded).expenses).toHaveLength(4)
    reloaded.dispatch({ type: 'undo' })
    reloaded.dispatch({ type: 'undo' })
    expect(group(reloaded).expenses).toEqual([])
    reloaded.dispatch({ type: 'redo' })
    expect(group(reloaded).expenses).toHaveLength(4)
  })

  it('undoing an edit of one copy brings the series copy back exactly once', () => {
    const time = clock('2026-03-08')
    const store = createStore({ storage: new MemoryStorage(), now: time.now })
    const { g, expense } = seed(store)
    const series = id(store.dispatch({ type: 'add-expense', group: g, expense: expense(1000), repeat: { every: 'week' } }))
    const copy = `${series}:2026-03-08`
    store.dispatch({ type: 'edit-expense', group: g, id: copy, expense: expense(50, '2026-03-08'), scope: 'this' })
    time.set('2026-03-15')
    store.dispatch({ type: 'undo' })
    expect(group(store).expenses.map((e) => [e.id, e.amount])).toEqual([
      [`${series}:2026-03-01`, 1000],
      [copy, 1000],
      [`${series}:2026-03-15`, 1000],
    ])
    store.dispatch({ type: 'redo' })
    expect(group(store).expenses.map((e) => [e.id, e.amount, e.series])).toEqual([
      [`${series}:2026-03-01`, 1000, series],
      [copy, 50, undefined],
      [`${series}:2026-03-15`, 1000, series],
    ])
  })

  it('brings copies up to date on load', () => {
    const storage = new MemoryStorage()
    const time = clock('2026-01-31')
    const store = createStore({ storage, now: time.now })
    const { g, expense } = seed(store)
    store.dispatch({ type: 'add-expense', group: g, expense: expense(1000, '2026-01-31'), repeat: { every: 'month' } })
    time.set('2026-03-31')
    const reloaded = createStore({ storage, now: time.now })
    expect(group(reloaded).expenses.map((e) => e.date)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
    expect(JSON.parse(storage.getItem(DATA_KEY)!).data.groups[0].expenses).toHaveLength(3)
  })
})

/** Windows sharing one storage; a write in one fires `receive` in the others, like the `storage` event. */
function windows() {
  const storage = new MemoryStorage()
  const stores: Store[] = []
  return (language?: string): Store => {
    const store: Store = createStore({
      storage: {
        getItem: (key) => storage.getItem(key),
        setItem: (key, value) => {
          storage.setItem(key, value)
          for (const other of stores) if (other !== store) other.receive(key)
        },
      },
      language,
    })
    stores.push(store)
    return store
  }
}

describe('sync between windows', () => {
  it('shows a change, its undo stacks and history in the other window', () => {
    const open = windows()
    const a = open()
    const b = open()
    const seen = vi.fn()
    b.subscribe(seen)
    const { g } = seed(a)
    expect(seen).toHaveBeenCalled()
    expect(b.getState().data).toEqual(a.getState().data)
    expect(b.getState().undo).toMatchObject({ code: 'add-person', params: { name: 'Bob' } })
    expect(b.getState().history).toHaveLength(3)

    b.dispatch({ type: 'undo' })
    expect(group(a).people.map((p) => p.name)).toEqual(['Amy'])
    expect(a.getState().redo).toMatchObject({ code: 'add-person' })
    a.dispatch({ type: 'redo' })
    expect(group(b).people).toHaveLength(2)
    id(b.dispatch({ type: 'add-person', group: g, name: 'Cat' }))
    expect(group(a).people).toHaveLength(3)
  })

  it('syncs dismissing the recovered notice', () => {
    const storage = new MemoryStorage()
    storage.items.set(DATA_KEY, 'broken')
    const a = createStore({ storage })
    const b = createStore({ storage })
    expect(b.getState().recovered).toBeDefined()
    a.dispatch({ type: 'dismiss-recovered' })
    b.receive(RECOVERED_KEY)
    expect(b.getState().recovered).toBeUndefined()
  })

  it('syncs settings and ignores unrelated keys', () => {
    const open = windows()
    const a = open()
    const b = open()
    a.dispatch({ type: 'set-theme', theme: 'dark' })
    expect(b.getState().settings.theme).toBe('dark')
    const state = b.getState()
    b.receive('other-app')
    expect(b.getState()).toBe(state)
  })

  it('keeps the selected group per window unless it was deleted; the last choice wins on the next load', () => {
    const open = windows()
    const a = open()
    const b = open()
    const { g } = seed(a)
    const beach = id(a.dispatch({ type: 'create-group', name: 'Beach', currency: 'USD' }))
    b.dispatch({ type: 'select-group', group: g })
    a.dispatch({ type: 'select-group', group: beach })
    a.dispatch({ type: 'set-language', language: 'es' })
    expect(b.getState().settings).toMatchObject({ group: g, language: 'es' })
    expect(selectedGroup(b.getState())?.id).toBe(g)
    expect(open().getState().settings.group).toBe(beach)

    a.dispatch({ type: 'delete-group', group: g })
    a.dispatch({ type: 'select-group', group: beach })
    expect(b.getState().settings.group).toBe(beach)
  })
})

describe('settings', () => {
  it('first visit follows the browser language; choices are saved but not undoable', () => {
    expect(createStore({ storage: new MemoryStorage(), language: 'es-AR' }).getState().settings).toEqual({
      language: 'es',
      theme: 'system',
      group: null,
    })
    const storage = new MemoryStorage()
    const store = createStore({ storage, language: 'en-US' })
    expect(store.getState().settings.language).toBe('en')
    const g = id(store.dispatch({ type: 'create-group', name: 'Trip', currency: 'USD' }))
    expect(store.dispatch({ type: 'set-language', language: 'fr' as never })).toEqual({ ok: false, error: 'invalid-setting' })
    expect(store.dispatch({ type: 'select-group', group: 'nope' })).toEqual({ ok: false, error: 'unknown-group' })
    store.dispatch({ type: 'set-language', language: 'es' })
    store.dispatch({ type: 'set-theme', theme: 'light' })
    store.dispatch({ type: 'select-group', group: g })
    expect(store.getState().history).toHaveLength(1)
    expect(store.getState().undo).toMatchObject({ code: 'create-group' })
    expect(createStore({ storage, language: 'en-US' }).getState().settings).toEqual({ language: 'es', theme: 'light', group: g })
    storage.items.set(SETTINGS_KEY, '{"language":"de","theme":"dark"')
    expect(createStore({ storage, language: 'es' }).getState().settings).toEqual({ language: 'es', theme: 'system', group: null })
  })

  it('selectedGroup falls back to the first group', () => {
    const store = createStore({ storage: new MemoryStorage() })
    expect(selectedGroup(store.getState())).toBeUndefined()
    const a = id(store.dispatch({ type: 'create-group', name: 'A', currency: 'USD' }))
    const b = id(store.dispatch({ type: 'create-group', name: 'B', currency: 'USD' }))
    store.dispatch({ type: 'select-group', group: b })
    expect(selectedGroup(store.getState())?.id).toBe(b)
    store.dispatch({ type: 'delete-group', group: b })
    expect(selectedGroup(store.getState())?.id).toBe(a)
  })
})

describe('connect', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('passes storage events on and checks the day on focus and every minute', () => {
    vi.useFakeTimers()
    const store = { receive: vi.fn(), tick: vi.fn() } as unknown as Store
    const target = new EventTarget()
    const disconnect = connect(store, target)
    target.dispatchEvent(Object.assign(new Event('storage'), { key: DATA_KEY }))
    expect(store.receive).toHaveBeenCalledWith(DATA_KEY)
    target.dispatchEvent(new Event('focus'))
    expect(store.tick).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60_000)
    expect(store.tick).toHaveBeenCalledTimes(2)
    disconnect()
    vi.advanceTimersByTime(60_000)
    target.dispatchEvent(new Event('focus'))
    expect(store.tick).toHaveBeenCalledTimes(2)
  })
})

describe('loading backups', () => {
  it('replace-all is one undoable step in history; undo and redo survive a reload', () => {
    const storage = new MemoryStorage()
    const store = createStore({ storage })
    const { g, expense } = seed(store)
    id(store.dispatch({ type: 'add-expense', group: g, expense: expense(400) }))
    const backup = store.getState().data
    id(store.dispatch({ type: 'create-group', name: 'House', currency: 'EUR' }))
    id(store.dispatch({ type: 'rename-group', group: g, name: 'Beach' }))
    const before = store.getState().data
    expect(store.dispatch({ type: 'replace-all', groups: backup.groups })).toEqual({ ok: true })
    expect(store.getState().data).toEqual(backup)
    expect(store.getState().history[0]).toMatchObject({ code: 'replace-all', params: { groups: 1 } })
    store.dispatch({ type: 'undo' })
    expect(store.getState().data).toEqual(before)
    const reloaded = createStore({ storage })
    reloaded.dispatch({ type: 'redo' })
    expect(reloaded.getState().data).toEqual(backup)
    reloaded.dispatch({ type: 'undo' })
    expect(reloaded.getState().data).toEqual(before)
  })

  it.each(['replace', 'keep-both'] as const)('import-group %s is one undoable step in history', (mode) => {
    const store = createStore({ storage: new MemoryStorage() })
    const { g, expense } = seed(store)
    id(store.dispatch({ type: 'add-expense', group: g, expense: expense(400) }))
    const backup = group(store)
    id(store.dispatch({ type: 'add-person', group: g, name: 'Cat' }))
    const before = store.getState().data
    const added = id(store.dispatch({ type: 'import-group', group: backup, mode }))
    const names = store.getState().data.groups.map((x) => x.name)
    expect(names).toEqual(mode === 'replace' ? ['Trip'] : ['Trip', 'Trip (2)'])
    expect(store.getState().history[0]).toMatchObject({ code: 'import-group', params: { mode } })
    expect(store.getState().data.groups.find((x) => x.id === added)!.people.map((p) => p.name)).toEqual(['Amy', 'Bob'])
    store.dispatch({ type: 'undo' })
    expect(store.getState().data).toEqual(before)
    store.dispatch({ type: 'redo' })
    expect(store.getState().data.groups.map((x) => x.name)).toEqual(names)
    expect(store.getState().data.groups.some((x) => x.id === added)).toBe(true)
  })
})

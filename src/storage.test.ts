import { describe, expect, it } from 'vitest'
import { loadTab, saveTab, STORAGE_KEY, UNREADABLE_KEY, type TabStorage } from './storage.ts'
import { emptyTab, type TabState } from './tab/index.ts'

function fakeStorage(initial: Record<string, string> = {}, failWrites = false) {
  const items = new Map(Object.entries(initial))
  const storage: TabStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error('QuotaExceededError')
      items.set(key, value)
    },
  }
  return { storage, items }
}

const state: TabState = {
  version: 1,
  people: [{ id: 'a', name: 'Ann' }],
  expenses: [{ id: 'e', description: 'Taxi', amountCents: 1250, paidBy: 'a', sharedWith: ['a'] }],
}

describe('loadTab', () => {
  it('starts empty with no notice when nothing is saved', () => {
    const { storage } = fakeStorage()
    expect(loadTab(storage)).toEqual({ state: emptyTab(), notice: null, canSave: true })
  })

  it('loads saved data', () => {
    const { storage } = fakeStorage({ [STORAGE_KEY]: JSON.stringify(state) })
    expect(loadTab(storage)).toEqual({ state, notice: null, canSave: true })
  })

  it('starts empty and keeps a copy of unreadable data', () => {
    const raw = '{"version":1,"people":[{"id":"a"}]'
    const { storage, items } = fakeStorage({ [STORAGE_KEY]: raw })
    const loaded = loadTab(storage)
    expect(loaded.state).toEqual(emptyTab())
    expect(loaded.canSave).toBe(true)
    expect(loaded.notice).toContain('could not be read')
    expect(loaded.notice).toContain(UNREADABLE_KEY)
    expect(items.get(UNREADABLE_KEY)).toBe(raw)
    expect(items.get(STORAGE_KEY)).toBe(raw)
  })

  it('treats valid JSON that is not Tab data as unreadable', () => {
    const { storage, items } = fakeStorage({ [STORAGE_KEY]: '{"version":2}' })
    expect(loadTab(storage).notice).toContain('unknown version')
    expect(items.get(UNREADABLE_KEY)).toBe('{"version":2}')
  })

  it('refuses to save when unreadable data cannot be copied', () => {
    const { storage } = fakeStorage({ [STORAGE_KEY]: 'nope' }, true)
    const loaded = loadTab(storage)
    expect(loaded.state).toEqual(emptyTab())
    expect(loaded.canSave).toBe(false)
    expect(loaded.notice).toContain("won't save over it")
  })

  it('reports unavailable storage', () => {
    expect(loadTab(null)).toMatchObject({ state: emptyTab(), canSave: false })
    const throwing: TabStorage = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {},
    }
    expect(loadTab(throwing).notice).toContain("isn't letting Tab save")
  })
})

describe('saveTab', () => {
  it('writes the state so loadTab reads it back', () => {
    const { storage } = fakeStorage()
    expect(saveTab(storage, state)).toBeNull()
    expect(loadTab(storage).state).toEqual(state)
  })

  it('returns a notice instead of throwing when a write fails', () => {
    const { storage } = fakeStorage({}, true)
    expect(saveTab(storage, state)).toContain("couldn't be saved")
    expect(saveTab(null, state)).toContain("isn't letting Tab save")
  })
})

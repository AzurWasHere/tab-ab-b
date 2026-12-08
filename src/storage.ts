import { emptyTab, parseTabText, type TabState } from './tab/index.ts'

export const STORAGE_KEY = 'tab'
export const UNREADABLE_KEY = `${STORAGE_KEY}:unreadable`

/** The part of `Storage` Tab uses, so tests can pass a fake. */
export type TabStorage = Pick<Storage, 'getItem' | 'setItem'>

export type Loaded = {
  state: TabState
  /** Plain-words problem to show, or null when all is well. */
  notice: string | null
  /** False when saving would overwrite unreadable data that could not be copied. */
  canSave: boolean
}

const UNAVAILABLE =
  "This browser isn't letting Tab save, so your changes will be lost when you close the page."

/** Returns localStorage, or null when the browser blocks it. */
export function browserStorage(): TabStorage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function loadTab(storage: TabStorage | null): Loaded {
  if (!storage) return { state: emptyTab(), notice: UNAVAILABLE, canSave: false }
  let raw: string | null
  try {
    raw = storage.getItem(STORAGE_KEY)
  } catch {
    return { state: emptyTab(), notice: UNAVAILABLE, canSave: false }
  }
  if (raw === null) return { state: emptyTab(), notice: null, canSave: true }
  const parsed = parseTabText(raw)
  if (parsed.ok) return { state: parsed.value, notice: null, canSave: true }
  try {
    storage.setItem(UNREADABLE_KEY, raw)
  } catch {
    return {
      state: emptyTab(),
      notice: `Your saved data could not be read and could not be set aside, so Tab won't save over it. Changes you make now will be lost when you close the page. ${parsed.error}`,
      canSave: false,
    }
  }
  return {
    state: emptyTab(),
    notice: `Your saved data could not be read, so Tab started empty. A copy of the old data is kept in this browser's storage under "${UNREADABLE_KEY}". ${parsed.error}`,
    canSave: true,
  }
}

/** Saves the whole state. Returns a plain-words problem, or null on success. */
export function saveTab(storage: TabStorage | null, state: TabState): string | null {
  if (!storage) return UNAVAILABLE
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    return null
  } catch {
    return "Your latest change couldn't be saved in this browser (storage may be full or blocked). It is kept while this page stays open."
  }
}

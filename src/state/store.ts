import { useSyncExternalStore } from 'react'
import { fail } from '../domain/money'
import { today } from '../domain/dates'
import { applyAction, regenerate, type DataAction, type Refusal } from './actions'
import { applyChanges, diff } from './changes'
import {
  LANGUAGES,
  THEMES,
  idMaker,
  type Data,
  type Group,
  type HistoryEntry,
  type Id,
  type Language,
  type LogEntry,
  type Saved,
  type Settings,
  type Step,
  type Theme,
} from './model'
import { isSaved, toSettings } from './validate'

export const DATA_KEY = 'tab:data'
export const SETTINGS_KEY = 'tab:settings'
/** Unreadable saved data is kept under `<BACKUP_KEY>:<ms since epoch>`, never overwriting an earlier kept copy. */
export const BACKUP_KEY = 'tab:data:backup'
/** Points at the latest kept copy until the user dismisses the notice: JSON `{key, time}`, or empty. */
export const RECOVERED_KEY = 'tab:data:recovered'
export const UNDO_LIMIT = 50
export const HISTORY_LIMIT = 500

export type Action =
  | DataAction
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'set-language'; language: Language }
  | { type: 'set-theme'; theme: Theme }
  | { type: 'select-group'; group: Id | null }
  /** Hides the `recovered` notice. The kept copy itself stays in storage. */
  | { type: 'dismiss-recovered' }

/**
 * `value` is the id of what an add or create made (a series id for a repeating expense).
 * `save-failed` is the one refusal after which the change is still applied in memory: only saving it failed.
 */
export type DispatchResult = { ok: true; value?: Id } | Refusal

export interface AppState {
  data: Data
  settings: Settings
  /** Newest first, at most HISTORY_LIMIT. */
  history: HistoryEntry[]
  /** What undo would revert and redo would repeat, for labels; absent when there is nothing. */
  undo?: LogEntry
  redo?: LogEntry
  /**
   * Set when saved data could not be read at load and the app started empty: the raw text, kept
   * under `key` in storage at `time` (ms since epoch). Stays across reloads until `dismiss-recovered`.
   */
  recovered?: Recovered
}

export interface Recovered {
  key: string
  time: number
  text: string
}

export interface Store {
  getState(): AppState
  subscribe(listener: () => void): () => void
  dispatch(action: Action): DispatchResult
  /** Reloads after a `storage` event from another window; last write wins. */
  receive(key: string | null): void
  /** Creates repeat copies that fell due (the day changed). Not an undo step, not in history. */
  tick(): void
}

export interface StoreOptions {
  storage: Pick<Storage, 'getItem' | 'setItem'>
  now?: () => Date
  /** `navigator.language`; Spanish on the first visit when it starts with `es`. */
  language?: string
}

const empty = (): Saved => ({ version: 1, data: { groups: [] }, undo: [], redo: [], history: [] })

function parse(raw: string): Saved | undefined {
  try {
    const value: unknown = JSON.parse(raw)
    return isSaved(value) ? value : undefined
  } catch {
    return undefined
  }
}

export function createStore({ storage, now = () => new Date(), language = '' }: StoreOptions): Store {
  const newId = idMaker(() => now().getTime())
  const defaults: Settings = { language: language.toLowerCase().startsWith('es') ? 'es' : 'en', theme: 'system', group: null }
  const listeners = new Set<() => void>()
  const day = () => today(now())

  const readSettings = (): Settings => {
    try {
      return toSettings(JSON.parse(storage.getItem(SETTINGS_KEY) ?? 'null'), defaults)
    } catch {
      return defaults
    }
  }
  const readRecovered = (): Recovered | undefined => {
    try {
      const v: unknown = JSON.parse(storage.getItem(RECOVERED_KEY) || 'null')
      if (typeof v !== 'object' || v === null) return undefined
      const { key, time } = v as Record<string, unknown>
      const text = typeof key === 'string' ? storage.getItem(key) : null
      return text !== null && typeof time === 'number' ? { key: key as string, time, text } : undefined
    } catch {
      return undefined
    }
  }

  // While true, the unreadable text could not be copied and still sits under DATA_KEY: never overwrite it.
  let hold = false
  let recovered = readRecovered()
  const readSaved = (): Saved => {
    const raw = storage.getItem(DATA_KEY)
    if (raw === null) return empty()
    const saved = parse(raw)
    if (saved) return saved
    const time = now().getTime()
    let key = `${BACKUP_KEY}:${time}`
    for (let n = 2; storage.getItem(key) !== null; n++) key = `${BACKUP_KEY}:${time}-${n}`
    if (!write(key, raw, false)) {
      hold = true
      recovered = { key: DATA_KEY, time, text: raw }
      return empty()
    }
    recovered = { key, time, text: raw }
    // Once the notice is saved, clear DATA_KEY so the next load does not keep a second copy.
    if (write(RECOVERED_KEY, { key, time })) write(DATA_KEY, empty())
    return empty()
  }

  const write = (key: string, value: unknown, json = true): boolean => {
    try {
      storage.setItem(key, json ? JSON.stringify(value) : (value as string))
      return true
    } catch {
      return false
    }
  }
  let saved = readSaved()
  let settings = readSettings()
  const view = (): AppState => {
    const label = (step?: Step): LogEntry | undefined => step && { code: step.code, params: step.params }
    return {
      data: saved.data,
      settings,
      history: saved.history,
      undo: label(saved.undo.at(-1)),
      redo: label(saved.redo.at(-1)),
      ...(recovered ? { recovered } : {}),
    }
  }
  let state = view()

  const publish = () => {
    state = view()
    for (const listener of listeners) listener()
  }
  /**
   * Saves the current data first: when storage is full, drops the oldest redo steps, then the oldest
   * undo steps, then halves the history, retrying each time. In-memory state follows what was saved.
   */
  const save = (): boolean => {
    if (hold) return false
    let next = saved
    while (!write(DATA_KEY, next)) {
      if (next.redo.length) next = { ...next, redo: next.redo.slice(1) }
      else if (next.undo.length) next = { ...next, undo: next.undo.slice(1) }
      else if (next.history.length) next = { ...next, history: next.history.slice(0, Math.floor(next.history.length / 2)) }
      else return false
    }
    if (next !== saved) {
      saved = next
      publish()
    }
    return true
  }
  const commit = (next: Saved): boolean => {
    saved = next
    publish()
    return save()
  }
  const done = (written: boolean, value?: Id): DispatchResult => (written ? { ok: true, value } : fail('save-failed'))
  const logged = (entry: LogEntry): HistoryEntry[] =>
    [{ time: now().getTime(), ...entry }, ...saved.history].slice(0, HISTORY_LIMIT)

  function tick() {
    const data = regenerate(saved.data, day())
    if (data !== saved.data) commit({ ...saved, data })
  }

  function setSettings(change: Partial<Settings>): DispatchResult {
    settings = { ...settings, ...change }
    publish()
    return done(write(SETTINGS_KEY, { version: 1, ...settings }))
  }

  function travel(direction: 'undo' | 'redo'): DispatchResult {
    tick()
    const from = direction === 'undo' ? saved.undo : saved.redo
    const step = from.at(-1)
    if (!step) return fail(direction === 'undo' ? 'nothing-to-undo' : 'nothing-to-redo')
    // Saved changes are per entity and copies have fixed ids, so regenerating afterwards only fills in or
    // drops derived copies; it never undoes the step or touches the stacks.
    const data = regenerate(applyChanges(saved.data, step.changes, direction === 'undo' ? 'before' : 'after'), day())
    const rest = from.slice(0, -1)
    const to = [...(direction === 'undo' ? saved.redo : saved.undo), step]
    return done(
      commit({
        ...saved,
        data,
        undo: direction === 'undo' ? rest : to,
        redo: direction === 'undo' ? to : rest,
        history: logged({ code: direction, params: { action: step.code, ...step.params } }),
      }),
    )
  }

  function dispatch(action: Action): DispatchResult {
    switch (action.type) {
      case 'set-language':
        return LANGUAGES.includes(action.language) ? setSettings({ language: action.language }) : fail('invalid-setting')
      case 'set-theme':
        return THEMES.includes(action.theme) ? setSettings({ theme: action.theme }) : fail('invalid-setting')
      case 'select-group':
        return action.group === null || saved.data.groups.some((g) => g.id === action.group)
          ? setSettings({ group: action.group })
          : fail('unknown-group')
      case 'undo':
      case 'redo':
        return travel(action.type)
      case 'dismiss-recovered': {
        recovered = undefined
        hold = false
        publish()
        return done(write(RECOVERED_KEY, '', false))
      }
    }
    tick()
    const result = applyAction(saved.data, action, { today: day(), newId })
    if (!result.ok) return result
    const { data, value, log } = result.value
    const changes = diff(saved.data, data)
    if (changes.length === 0) return { ok: true, value }
    return done(
      commit({
        ...saved,
        data,
        undo: [...saved.undo, { ...log, changes }].slice(-UNDO_LIMIT),
        redo: [],
        history: logged(log),
      }),
      value,
    )
  }

  function receive(key: string | null) {
    if (key === RECOVERED_KEY) {
      recovered = readRecovered()
      publish()
      return
    }
    if (key !== null && key !== DATA_KEY && key !== SETTINGS_KEY) return
    if (key !== SETTINGS_KEY) {
      const raw = storage.getItem(DATA_KEY)
      const next = raw === null ? empty() : parse(raw)
      if (next) saved = next
    }
    if (key !== DATA_KEY) {
      // The selected group is per window: keep this window's choice unless that group is gone.
      // The saved one, last chosen in any window, still wins on the next load.
      const next = readSettings()
      const own = saved.data.groups.some((g) => g.id === settings.group)
      settings = own ? { ...next, group: settings.group } : next
    }
    publish()
  }

  tick()
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispatch,
    receive,
    tick,
  }
}

/** Wires a store to a window: `storage` events from other windows, and a day check on focus and once a minute. */
export function connect(store: Store, target: EventTarget, every = 60_000): () => void {
  const onStorage = (e: Event) => store.receive((e as StorageEvent).key)
  const onFocus = () => store.tick()
  target.addEventListener('storage', onStorage)
  target.addEventListener('focus', onFocus)
  const timer = setInterval(onFocus, every)
  return () => {
    target.removeEventListener('storage', onStorage)
    target.removeEventListener('focus', onFocus)
    clearInterval(timer)
  }
}

let shared: Store | undefined

/** The app's store: `localStorage`, synced with other windows. Created on first use. */
export function appStore(): Store {
  if (!shared) {
    shared = createStore({ storage: localStorage, language: navigator.language })
    connect(shared, window)
  }
  return shared
}

/** The whole app state; re-renders on every change, from this window or another. */
export function useAppState(): AppState {
  const store = appStore()
  return useSyncExternalStore(store.subscribe, store.getState)
}

/** The one way to change anything. Refusals carry an error code for the UI to translate. */
export const dispatch = (action: Action): DispatchResult => appStore().dispatch(action)

/** The selected group, or the first one when none is selected or it was deleted. */
export const selectedGroup = (state: AppState): Group | undefined =>
  state.data.groups.find((g) => g.id === state.settings.group) ?? state.data.groups[0]

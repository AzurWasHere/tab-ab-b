import { createContext, useContext } from 'react'
import type { DataAction, Refusal } from './state/actions'
import { dispatch, type Action, type DispatchResult } from './state/store'

export interface Notices {
  /** `dispatch`, plus the shared warning when a change could not be saved (`save-failed`). */
  act: (action: Action) => DispatchResult
  /** Reads `text` out through the polite status region. */
  announce: (text: string) => void
}

export const NoticesContext = createContext<Notices>({ act: dispatch, announce: () => {} })

/** Use for every change from the UI instead of `dispatch`, so `save-failed` is always shown. */
export const useAct = () => useContext(NoticesContext).act
export const useAnnounce = () => useContext(NoticesContext).announce

/**
 * Runs a change with `useAct` and announces `done` once it is made. Returns the refusal to show next
 * to its field, or nothing (`save-failed` keeps the change and is shown by `act`).
 */
export function useChange() {
  const act = useAct()
  const announce = useAnnounce()
  return (action: DataAction, done: string): Refusal | undefined => {
    const result = act(action)
    if (!result.ok && result.error !== 'save-failed') return result
    announce(done)
  }
}

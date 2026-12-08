import { createContext, useContext } from 'react'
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

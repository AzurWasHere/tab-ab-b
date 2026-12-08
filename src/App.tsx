import { useEffect, useLayoutEffect, useMemo, useReducer, useState } from 'react'
import { NoticesContext, type Notices } from './act'
import { AppBackup, RecoveredNotice } from './Backup'
import { GroupView } from './GroupView'
import { Groups } from './Groups'
import { Header } from './Header'
import { History } from './History'
import { MESSAGES, ShownLanguage } from './i18n'
import { dispatch, selectedGroup, useAppState } from './state/store'
import './App.css'

const SETTINGS_ACTIONS: string[] = ['set-language', 'set-theme', 'select-group', 'dismiss-recovered']

export default function App() {
  const state = useAppState()
  const { language, theme } = state.settings
  const [shown, setShown] = useState(language)
  const [, recheck] = useReducer((n: number) => n + 1, 0)
  // A language change from another window waits until no dialog is open here: remounting the group view
  // would throw away half-typed text, and keeping it would read numbers and dates in the wrong format.
  // A change made here applies at once (the header is inert while a dialog is open).
  const waiting = shown !== language
  if (waiting && !document.querySelector('dialog[open]')) setShown(language)
  useEffect(() => {
    if (!waiting) return
    document.addEventListener('close', recheck, true)
    return () => document.removeEventListener('close', recheck, true)
  }, [waiting])
  const t = MESSAGES[shown]
  const group = selectedGroup(state)
  // Counters, so a repeated message is a new element and is announced again.
  const [saveFailed, setSaveFailed] = useState(0)
  const [status, setStatus] = useState({ text: '', n: 0 })

  const notices = useMemo<Notices>(
    () => ({
      act(action) {
        const result = dispatch(action)
        // Settings are saved apart from data, so only a saved data change means unsaved data is gone.
        if (!result.ok) {
          if (result.error === 'save-failed') setSaveFailed((n) => n + 1)
        } else if (!SETTINGS_ACTIONS.includes(action.type)) setSaveFailed(0)
        return result
      },
      announce: (text) => setStatus((s) => ({ text, n: s.n + 1 })),
    }),
    [],
  )

  // Before paint, so a remembered theme never flashes the device one. `system` leaves it to the device.
  useLayoutEffect(() => {
    document.documentElement.lang = shown
    document.documentElement.dataset.theme = theme
  }, [shown, theme])

  return (
    <ShownLanguage.Provider value={shown}>
      <NoticesContext.Provider value={notices}>
        <Header />
        <div role="alert" className="alerts">
          {saveFailed > 0 && (
            <div key={saveFailed} className="banner warning">
              <p>{t.saveFailed}</p>
              <button type="button" onClick={() => setSaveFailed(0)}>
                {t.dismiss}
              </button>
            </div>
          )}
          <RecoveredNotice />
        </div>
        <div className="layout">
          <aside className="sidebar">
            <Groups />
            <AppBackup />
          </aside>
          <main className="content">
            {group ? (
              // Remount on a language change too: half-typed numbers and dates are read in the language they were typed in.
              <GroupView key={`${group.id}-${shown}`} group={group} />
            ) : (
              <section className="panel empty" aria-labelledby="empty-title">
                <h2 id="empty-title">{t.noGroups}</h2>
                <p>{t.noGroupsHint}</p>
              </section>
            )}
          </main>
          <History />
        </div>
        <div role="status" className="sr-only">
          <span key={status.n}>{status.text}</span>
        </div>
      </NoticesContext.Provider>
    </ShownLanguage.Provider>
  )
}

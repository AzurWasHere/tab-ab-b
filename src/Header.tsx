import { useEffect, useEffectEvent } from 'react'
import { useAct, useAnnounce } from './act'
import { Field } from './components/Field'
import { describe, errorText, useT } from './i18n'
import { LANGUAGES, THEMES, type Language, type Theme } from './state/model'
import { useAppState } from './state/store'

const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', es: 'Español' }
const TEXT_FIELD = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, [contenteditable]'

/** App title, undo and redo (buttons and Ctrl/Cmd+Z, Ctrl/Cmd+Y, Ctrl/Cmd+Shift+Z), language and theme. */
export function Header() {
  const state = useAppState()
  const t = useT()
  const act = useAct()
  const announce = useAnnounce()

  const run = (direction: 'undo' | 'redo') => {
    const entry = state[direction]
    if (!entry) return announce(t.errors[`nothing-to-${direction}`])
    const result = act({ type: direction })
    if (result.ok || result.error === 'save-failed') announce((direction === 'undo' ? t.undone : t.redone)(describe(t, entry)))
    else announce(errorText(t, result))
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    // Text fields keep their own undo; a modal dialog must not change what is behind it.
    if (e.target instanceof Element && e.target.closest(TEXT_FIELD)) return
    if (document.querySelector('dialog[open]')) return
    const key = e.key.toLowerCase()
    const direction = key === 'z' && !e.shiftKey ? 'undo' : key === 'y' || key === 'z' ? 'redo' : undefined
    if (!direction) return
    e.preventDefault()
    run(direction)
  })
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const button = (direction: 'undo' | 'redo') => {
    const entry = state[direction]
    const label = entry ? (direction === 'undo' ? t.undoWhat : t.redoWhat)(describe(t, entry)) : t[direction]
    return (
      // aria-disabled, not disabled: the button keeps focus after the last undo.
      <button type="button" className="undo-redo" aria-disabled={!entry} title={label} onClick={() => run(direction)}>
        {label}
      </button>
    )
  }

  return (
    <header className="topbar">
      <div className="brand">
        <h1>{t.appName}</h1>
        <p className="tagline">{t.tagline}</p>
      </div>
      <div className="toolbar">
        <div className="history-buttons">
          {button('undo')}
          {button('redo')}
        </div>
        <div className="settings" role="group" aria-label={t.settings}>
          <Field label={t.language}>
            {(control) => (
              <select
                {...control}
                value={state.settings.language}
                onChange={(e) => act({ type: 'set-language', language: e.target.value as Language })}
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l} lang={l}>
                    {LANGUAGE_NAMES[l]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t.theme}>
            {(control) => (
              <select {...control} value={state.settings.theme} onChange={(e) => act({ type: 'set-theme', theme: e.target.value as Theme })}>
                {THEMES.map((theme) => (
                  <option key={theme} value={theme}>
                    {t.themes[theme]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      </div>
    </header>
  )
}

import { useRef, useState, type FormEvent } from 'react'
import { useAct, useAnnounce } from './act'
import { Field } from './components/Field'
import { CURRENCIES, type Currency } from './domain/money'
import { normalizeName } from './domain/names'
import { compareByName } from './domain/shares'
import { errorText, useT } from './i18n'
import type { Refusal } from './state/actions'
import { selectedGroup, useAppState } from './state/store'

/** The group list, alphabetical, and the form to create a group. */
export function Groups() {
  const state = useAppState()
  const t = useT()
  const act = useAct()
  const selected = selectedGroup(state)
  const groups = [...state.data.groups].sort(compareByName)
  return (
    <section className="panel" aria-labelledby="groups-title">
      {/* Focus lands here when the selected group is deleted. */}
      <h2 id="groups-title" tabIndex={-1}>
        {t.groups}
      </h2>
      {groups.length > 0 && (
        <ul className="group-list">
          {groups.map((g) => (
            <li key={g.id}>
              <button
                type="button"
                aria-current={g.id === selected?.id ? 'true' : undefined}
                onClick={() => act({ type: 'select-group', group: g.id })}
              >
                <span className="group-name">{g.name}</span> <span className="muted">{g.currency}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <CreateGroup />
    </section>
  )
}

function CreateGroup() {
  const t = useT()
  const act = useAct()
  const announce = useAnnounce()
  const [name, setName] = useState('')
  const [currency, setCurrency] = useState<Currency>(t.lang === 'es' ? 'EUR' : 'USD')
  const [error, setError] = useState<Refusal>()
  const input = useRef<HTMLInputElement>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = act({ type: 'create-group', name, currency })
    if (!result.ok && result.error !== 'save-failed') {
      setError(result)
      input.current?.focus()
      return
    }
    if (result.ok && result.value) act({ type: 'select-group', group: result.value })
    announce(t.created(normalizeName(name)))
    setName('')
    setError(undefined)
  }

  return (
    <form className="stack" onSubmit={submit} aria-labelledby="new-group-title" noValidate>
      <h3 id="new-group-title">{t.newGroup}</h3>
      <Field label={t.name} error={error && errorText(t, error)}>
        {(control) => (
          <input
            {...control}
            ref={input}
            type="text"
            autoComplete="off"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError(undefined)
            }}
          />
        )}
      </Field>
      <Field label={t.homeCurrency}>
        {(control) => (
          <select {...control} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
      </Field>
      <button type="submit" className="primary">
        {t.createGroup}
      </button>
    </form>
  )
}

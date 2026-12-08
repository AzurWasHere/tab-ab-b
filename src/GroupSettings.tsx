import { useRef, useState, type FormEvent } from 'react'
import { useAct, useAnnounce } from './act'
import { GroupExport } from './Backup'
import { Dialog } from './components/Dialog'
import { Field } from './components/Field'
import { CURRENCIES, type Currency } from './domain/money'
import { normalizeName } from './domain/names'
import { errorText, useT } from './i18n'
import type { Refusal } from './state/actions'
import type { Group } from './state/model'

/** Rename, home currency (while the group has no expenses or payments) and delete with confirmation. */
export function GroupSettings({ group }: { group: Group }) {
  const t = useT()
  const act = useAct()
  const announce = useAnnounce()
  const [name, setName] = useState(group.name)
  const [currency, setCurrency] = useState(group.currency)
  // Follow changes from undo or another window without remounting (which would drop focus).
  const [shown, setShown] = useState(group)
  if (shown !== group) {
    setShown(group)
    if (shown.name !== group.name) setName(group.name)
    if (shown.currency !== group.currency) setCurrency(group.currency)
  }
  const [nameError, setNameError] = useState<Refusal>()
  const [currencyError, setCurrencyError] = useState<Refusal>()
  const [confirming, setConfirming] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)
  const locked = group.expenses.length > 0 || group.payments.length > 0 || group.series.length > 0

  const rename = (e: FormEvent) => {
    e.preventDefault()
    const result = act({ type: 'rename-group', group: group.id, name })
    if (!result.ok && result.error !== 'save-failed') {
      setNameError(result)
      nameInput.current?.focus()
      return
    }
    setNameError(undefined)
    announce(t.renamed(normalizeName(name)))
  }

  const changeCurrency = (e: FormEvent) => {
    e.preventDefault()
    const result = act({ type: 'set-group-currency', group: group.id, currency })
    if (!result.ok && result.error !== 'save-failed') return setCurrencyError(result)
    setCurrencyError(undefined)
    announce(t.currencyChanged(currency))
  }

  const remove = () => {
    const result = act({ type: 'delete-group', group: group.id })
    setConfirming(false)
    announce(result.ok || result.error === 'save-failed' ? t.deleted(group.name) : errorText(t, result))
  }

  return (
    <div className="stack">
      <form className="inline-form" onSubmit={rename} noValidate>
        <Field label={t.groupName} error={nameError && errorText(t, nameError)}>
          {(control) => (
            <input
              {...control}
              ref={nameInput}
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setNameError(undefined)
              }}
            />
          )}
        </Field>
        <button type="submit">{t.rename}</button>
      </form>
      <form className="inline-form" onSubmit={changeCurrency} noValidate>
        <Field
          label={t.homeCurrency}
          hint={locked ? t.errors['currency-locked'] : undefined}
          error={currencyError && errorText(t, currencyError)}
        >
          {(control) => (
            <select {...control} value={currency} disabled={locked} onChange={(e) => setCurrency(e.target.value as Currency)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
        </Field>
        {!locked && <button type="submit">{t.changeCurrency}</button>}
      </form>
      <GroupExport group={group} />
      <div>
        <button type="button" className="danger" onClick={() => setConfirming(true)}>
          {t.deleteGroup}
        </button>
      </div>
      <Dialog
        open={confirming}
        title={t.deleteTitle(group.name)}
        onClose={() => setConfirming(false)}
        fallbackFocus={() => document.getElementById('groups-title')}
      >
        <p>{t.deleteBody}</p>
        <div className="actions">
          <button type="button" onClick={() => setConfirming(false)}>
            {t.cancel}
          </button>
          <button type="button" className="danger" onClick={remove}>
            {t.delete}
          </button>
        </div>
      </Dialog>
    </div>
  )
}

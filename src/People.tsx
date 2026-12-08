import { useRef, useState, type FormEvent } from 'react'
import { useChange } from './act'
import { DateInput } from './components/DateInput'
import { Dialog } from './components/Dialog'
import { NameForm } from './components/NameForm'
import { today } from './domain/dates'
import { normalizeName } from './domain/names'
import { compareByName } from './domain/shares'
import type { Member } from './domain/ledger'
import { errorText, formatDate, parseDate, useT } from './i18n'
import type { Refusal } from './state/actions'
import type { Group, Id } from './state/model'

type Mode = 'rename' | 'leave' | 'remove'

/** The group's people, alphabetical: add, rename, mark as left (or clear it) and remove with confirmation. */
export function People({ group }: { group: Group }) {
  const t = useT()
  const change = useChange()
  const [editing, setEditing] = useState<{ id: Id; mode: Mode }>()
  // A refused remove, shown under that person's buttons.
  const [refused, setRefused] = useState<{ id: Id; refusal: Refusal }>()
  const addInput = useRef<HTMLInputElement>(null)
  const people = [...group.people].sort(compareByName)
  const person = editing && group.people.find((p) => p.id === editing.id)
  const close = () => setEditing(undefined)
  const open = (id: Id, mode: Mode) => {
    setRefused(undefined)
    setEditing({ id, mode })
  }
  // Closes the dialog once the change is made; otherwise hands the refusal to the form.
  const done = (refusal: Refusal | undefined) => {
    if (!refusal) close()
    return refusal
  }

  const remove = (p: Member) => {
    const refusal = change({ type: 'remove-person', group: group.id, id: p.id }, t.personRemoved(p.name))
    close()
    if (refusal) setRefused({ id: p.id, refusal })
  }

  const title =
    person &&
    { rename: t.renamePerson(person.name), leave: t.leaveTitle(person.name), remove: t.removeTitle(person.name) }[editing.mode]

  return (
    <div className="stack">
      {people.length === 0 ? (
        <p className="muted">{t.noPeople}</p>
      ) : (
        <ul className="rows">
          {people.map((p) => (
            <li key={p.id}>
              <div className="row-text">
                <span id={`person-${p.id}`} className="row-name">
                  {p.name}
                </span>
                {p.left && <span className="muted">{t.leftOn(formatDate(p.left, t.lang))}</span>}
              </div>
              <div className="row-actions">
                <button type="button" aria-describedby={`person-${p.id}`} onClick={() => open(p.id, 'rename')}>
                  {t.rename}
                </button>
                <button type="button" aria-describedby={`person-${p.id}`} onClick={() => open(p.id, 'leave')}>
                  {p.left ? t.changeLeft : t.markLeft}
                </button>
                <button
                  type="button"
                  aria-describedby={refused?.id === p.id ? `person-${p.id} refused-${p.id}` : `person-${p.id}`}
                  onClick={() => open(p.id, 'remove')}
                >
                  {t.remove}
                </button>
              </div>
              {refused?.id === p.id && (
                <p id={`refused-${p.id}`} className="field-error row-error" role="alert">
                  {errorText(t, refused.refusal)}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <NameForm
        label={t.personName}
        submitLabel={t.add}
        inputRef={addInput}
        onSubmit={(name) => change({ type: 'add-person', group: group.id, name }, t.personAdded(normalizeName(name)))}
      />
      <Dialog open={!!person} title={title ?? ''} onClose={close} fallbackFocus={() => addInput.current}>
        {person && editing.mode === 'rename' && (
          <NameForm
            label={t.name}
            submitLabel={t.save}
            initial={person.name}
            onCancel={close}
            onSubmit={(name) =>
              done(change({ type: 'rename-person', group: group.id, id: person.id, name }, t.personRenamed(normalizeName(name))))
            }
          />
        )}
        {person && editing.mode === 'leave' && (
          <LeaveForm
            person={person}
            onCancel={close}
            onSave={(date) =>
              done(change({ type: 'set-left', group: group.id, id: person.id, date }, t.personLeft(person.name, formatDate(date, t.lang))))
            }
            onClear={() => done(change({ type: 'clear-left', group: group.id, id: person.id }, t.leaveCleared(person.name)))}
          />
        )}
        {person && editing.mode === 'remove' && (
          <>
            <p>{t.removeBody}</p>
            <div className="actions">
              <button type="button" onClick={close}>
                {t.cancel}
              </button>
              <button type="button" className="danger" onClick={() => remove(person)}>
                {t.remove}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  )
}

interface LeaveFormProps {
  person: Member
  onSave: (date: string) => Refusal | undefined
  onClear: () => Refusal | undefined
  onCancel: () => void
}

/** The leave date, typed in the language's order; starts on the saved date or today. */
function LeaveForm({ person, onSave, onClear, onCancel }: LeaveFormProps) {
  const t = useT()
  const [text, setText] = useState(formatDate(person.left ?? today(), t.lang))
  const [submitted, setSubmitted] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const parsed = parseDate(text, t.lang)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (parsed.ok) setRefusal(onSave(parsed.value))
  }

  const error = refusal ? errorText(t, refusal) : submitted && !parsed.ok ? t.dateError[parsed.error] : undefined
  return (
    <form className="stack" onSubmit={submit} noValidate>
      <p>{t.leaveBody}</p>
      <DateInput
        label={t.leaveDate}
        value={text}
        error={error}
        onChange={(value) => {
          setText(value)
          setSubmitted(false)
          setRefusal(undefined)
        }}
      />
      <div className="actions">
        <button type="button" onClick={onCancel}>
          {t.cancel}
        </button>
        {person.left && (
          <button type="button" onClick={() => setRefusal(onClear())}>
            {t.clearLeft}
          </button>
        )}
        <button type="submit" className="primary">
          {t.save}
        </button>
      </div>
    </form>
  )
}

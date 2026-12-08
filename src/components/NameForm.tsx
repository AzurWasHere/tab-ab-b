import { useRef, useState, type FormEvent, type RefObject } from 'react'
import { normalizeName } from '../domain/names'
import { errorText, useT } from '../i18n'
import type { Refusal } from '../state/actions'
import { Field } from './Field'

interface NameFormProps {
  label: string
  submitLabel: string
  /** Starting text. A rename that leaves it unchanged closes without a change. */
  initial?: string
  /** Makes the change; returns the refusal to show, or nothing once it is done. */
  onSubmit: (name: string) => Refusal | undefined
  /** Given in a dialog: shows Cancel first, as ADR 0023 asks. Without it the form is inline and clears after each add. */
  onCancel?: () => void
  /** For focus to land on when what opened a dialog is gone. */
  inputRef?: RefObject<HTMLInputElement | null>
}

/** One name field and its button, for adding or renaming a person or a category. */
export function NameForm({ label, submitLabel, initial = '', onSubmit, onCancel, inputRef }: NameFormProps) {
  const t = useT()
  const [name, setName] = useState(initial)
  const [error, setError] = useState<Refusal>()
  const own = useRef<HTMLInputElement>(null)
  const input = inputRef ?? own

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (onCancel && initial && normalizeName(name) === initial) return onCancel()
    const refusal = onSubmit(name)
    setError(refusal)
    if (refusal) input.current?.focus()
    else if (!onCancel) setName('')
  }

  const field = (
    <Field label={label} error={error && errorText(t, error)}>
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
  )

  return onCancel ? (
    <form className="stack" onSubmit={submit} noValidate>
      {field}
      <div className="actions">
        <button type="button" onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="submit" className="primary">
          {submitLabel}
        </button>
      </div>
    </form>
  ) : (
    <form className="inline-form" onSubmit={submit} noValidate>
      {field}
      <button type="submit">{submitLabel}</button>
    </form>
  )
}

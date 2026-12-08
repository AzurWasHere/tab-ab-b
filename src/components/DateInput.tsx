import { useState } from 'react'
import type { IsoDate } from '../domain/dates'
import type { Result } from '../domain/money'
import { parseDate, useT } from '../i18n'
import { Field } from './Field'

interface DateInputProps {
  label: string
  /** Typed text; start it with `formatDate(iso, t.lang)`. */
  value: string
  /** The typed text and the IsoDate it means in the current language. */
  onChange: (text: string, parsed: Result<IsoDate, 'empty' | 'invalid-date'>) => void
  /** A message from the caller (a refusal); wins over the input's own parse error. */
  error?: string
}

/**
 * Date typed as text in the language's order (en mm/dd/yyyy, es dd/mm/aaaa, shown as a hint), not the
 * browser's date picker, whose format follows the browser. Shows its own error once the field loses focus.
 */
export function DateInput({ label, value, onChange, error }: DateInputProps) {
  const t = useT()
  const [touched, setTouched] = useState(false)
  const parsed = parseDate(value, t.lang)
  const own = touched && value.trim() && !parsed.ok ? t.dateError[parsed.error] : undefined
  return (
    <Field label={label} hint={t.dateHint} error={error ?? own}>
      {(control) => (
        <input
          {...control}
          type="text"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value, parseDate(e.target.value, t.lang))}
          onBlur={() => setTouched(true)}
        />
      )}
    </Field>
  )
}

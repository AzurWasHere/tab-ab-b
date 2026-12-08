import { useState } from 'react'
import { parseNumber, type NumberError, type NumberKind, type Result } from '../domain/money'
import { useT } from '../i18n'
import { Field } from './Field'

interface NumberInputProps {
  label: string
  /** What the number means (ADR 0002): amount in cents, rate in millionths, percent in hundredths, whole parts. */
  kind?: NumberKind
  value: string
  /** The typed text and what it parses to in the current language. */
  onChange: (text: string, parsed: Result<number, NumberError>) => void
  /** A message from the caller (a refusal); wins over the input's own parse error. */
  error?: string
  /** Zero is a valid value (a receipt's tax or tip), so it shows no error of its own. */
  allowZero?: boolean
  /** Ids of messages about a group this input is part of (a sum that does not add up); they describe it and mark it invalid. */
  describedBy?: string
}

/**
 * Text input for a number typed in the current language (`1,234.56` or `1.234,56`), parsed with
 * `parseNumber`. Shows its own parse error once the field loses focus; an empty field is left to the caller.
 */
export function NumberInput({ label, kind = 'amount', value, onChange, error, allowZero, describedBy }: NumberInputProps) {
  const t = useT()
  const [touched, setTouched] = useState(false)
  const parsed = parseNumber(value, kind, t.lang)
  const own =
    touched && value.trim() && !parsed.ok && !(allowZero && parsed.error === 'zero') ? t.numberError(parsed.error, kind) : undefined
  return (
    <Field label={label} error={error ?? own}>
      {(control) => (
        <input
          {...control}
          aria-describedby={[control['aria-describedby'], describedBy].filter(Boolean).join(' ') || undefined}
          aria-invalid={control['aria-invalid'] ?? (describedBy ? true : undefined)}
          type="text"
          inputMode={kind === 'parts' ? 'numeric' : 'decimal'}
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value, parseNumber(e.target.value, kind, t.lang))}
          onBlur={() => setTouched(true)}
        />
      )}
    </Field>
  )
}

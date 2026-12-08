import { useId, type ReactNode } from 'react'

/** Props a Field hands its control so the label, hint and error are tied to it. */
export interface ControlProps {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

interface FieldProps {
  label: string
  /** Shown under the label, read with the control (a format, or why it is disabled). */
  hint?: string
  /** Translated message; marks the control invalid and is announced (`role="alert"`). */
  error?: string
  children: (control: ControlProps) => ReactNode
}

/** A labelled control with an optional hint and error, for every form field in the app. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      {children({ id, 'aria-describedby': describedBy || undefined, 'aria-invalid': error ? true : undefined })}
      {error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

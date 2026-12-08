import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { DateInput } from './components/DateInput'
import { Field } from './components/Field'
import { NumberInput } from './components/NumberInput'
import { CURRENCIES, formatAmount, type Cents, type Currency } from './domain/money'
import {
  eligible,
  errorKey,
  formErrors,
  formFrom,
  newForm,
  preview,
  readForm,
  withSeveral,
  withSplit,
  VALUE_KIND,
  type ExpenseForm as Form,
  type FormError,
  type SplitKind,
} from './expense-form'
import { categoryName, errorText, formatDate, formatPercent, useT, type Messages } from './i18n'
import type { Refusal } from './state/actions'
import type { ExpenseFields, Group } from './state/model'

const SPLITS: SplitKind[] = ['even', 'exact', 'percent', 'parts']

interface ExpenseFormProps {
  group: Group
  /** The expense being edited. Without it the form starts as `newForm`. */
  initial?: ExpenseFields
  submitLabel: string
  /** Makes the change; returns the refusal to show, or nothing once it is done. */
  onSubmit: (fields: ExpenseFields) => Refusal | undefined
  onCancel: () => void
}

const message = (t: Messages, e: FormError | undefined): string | undefined =>
  !e ? undefined : e.kind === 'number' ? t.numberError(e.code, e.number) : e.kind === 'date' ? t.dateError[e.code] : errorText(t, e.refusal)

/**
 * The whole expense: description, date, category, amount and currency (with the rate when foreign),
 * payers and how it is shared, with a live preview of each share and what is left to assign.
 * Errors show once saving was tried, next to their field, and follow the form as it is fixed.
 */
export function ExpenseForm({ group, initial, submitLabel, onSubmit, onCancel }: ExpenseFormProps) {
  const t = useT()
  const [form, setForm] = useState<Form>(() => (initial ? formFrom(initial, t.lang) : newForm(group, t.lang)))
  const [submitted, setSubmitted] = useState(false)
  // A refusal only saving reveals (the expense was deleted meanwhile); cleared by any change.
  const [refused, setRefused] = useState<{ key: string; error: FormError }>()
  const [attempt, setAttempt] = useState(0)
  const ref = useRef<HTMLFormElement>(null)
  const radioName = useId()

  useEffect(() => {
    if (attempt) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]')?.focus()
  }, [attempt])

  const update = (next: Form) => {
    setForm(next)
    setRefused(undefined)
  }
  const set = (patch: Partial<Form>) => update({ ...form, ...patch })

  const { active, gone } = eligible(group, form, t.lang)
  const live = preview(group, form, t.lang)
  const errors = submitted ? { ...formErrors(group, form, t.lang), ...(refused && { [refused.key]: refused.error }) } : {}
  const error = (key: string) => message(t, errors[key])
  const foreign = form.currency !== group.currency
  const money = (cents: Cents, currency: Currency = form.currency) => formatAmount(cents, currency, t.lang)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    const { fields } = readForm(group, form, t.lang)
    const refusal = fields && onSubmit(fields)
    if (fields && !refusal) return
    if (fields && refusal) setRefused({ key: errorKey(refusal, fields, group, form.several), error: { kind: 'refusal', refusal } })
    setAttempt((n) => n + 1)
  }

  const share = (id: string) => {
    const s = live.shares?.[id]
    if (!s) return null
    return (
      <span className="share">{s.home === undefined ? money(s.amount) : `${money(s.amount)} (${money(s.home, group.currency)})`}</span>
    )
  }

  /** What is left to assign; `format` shows the number. */
  const left = (value: number | undefined, format: (n: number) => string) =>
    value !== undefined && (
      <p className="hint">{value === 0 ? t.allAssigned : value > 0 ? t.leftToAssign(format(value)) : t.overBy(format(-value))}</p>
    )

  /** An error about a whole group of inputs; focusable so a failed save can land on it. */
  const groupError = (key: string): ReactNode =>
    error(key) && (
      <p className="field-error" role="alert" tabIndex={-1} data-error>
        {error(key)}
      </p>
    )

  return (
    <form ref={ref} className="stack" onSubmit={submit} noValidate>
      <Field label={t.description} error={error('description')}>
        {(control) => (
          <input {...control} type="text" autoComplete="off" value={form.description} onChange={(e) => set({ description: e.target.value })} />
        )}
      </Field>
      <DateInput label={t.date} value={form.date} error={error('date')} onChange={(date) => set({ date })} />
      {gone.length > 0 && (
        <p className="hint">{t.leftBefore(gone.map((p) => `${p.name} (${formatDate(p.left ?? '', t.lang)})`).join(', '))}</p>
      )}
      <Field label={t.category}>
        {(control) => (
          <select {...control} value={form.category} onChange={(e) => set({ category: e.target.value })}>
            {group.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(t, c)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="form-row">
        <NumberInput label={t.amount} value={form.amount} error={error('amount')} onChange={(amount) => set({ amount })} />
        <Field label={t.currency}>
          {(control) => (
            <select {...control} value={form.currency} onChange={(e) => set({ currency: e.target.value as Currency })}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {foreign && (
        <div className="stack">
          <NumberInput
            kind="rate"
            label={t.rateLabel(form.currency, group.currency)}
            value={form.rate}
            error={error('rate')}
            onChange={(rate) => set({ rate })}
          />
          {live.home !== undefined && <p className="hint">{t.inHome(money(live.home, group.currency))}</p>}
        </div>
      )}

      <fieldset className="stack">
        <legend>{t.paidBy}</legend>
        {form.several ? (
          <>
            <p className="hint">{t.blankHint}</p>
            {active.map((p) => (
              <NumberInput
                key={p.id}
                label={p.name}
                value={form.paid[p.id] ?? ''}
                error={error(`paid-${p.id}`)}
                onChange={(text) => set({ paid: { ...form.paid, [p.id]: text } })}
              />
            ))}
            {left(live.paidLeft, (n) => money(n))}
          </>
        ) : (
          <Field label={t.whoPaid} error={error('payer')}>
            {(control) => (
              <select {...control} value={active.some((p) => p.id === form.payer) ? form.payer : ''} onChange={(e) => set({ payer: e.target.value })}>
                {!active.some((p) => p.id === form.payer) && <option value="" />}
                {active.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        <label className="check">
          <input type="checkbox" checked={form.several} onChange={(e) => update(withSeveral(form, e.target.checked))} />
          {t.severalPayers}
        </label>
        {groupError('payers')}
      </fieldset>

      <fieldset className="choices">
        <legend>{t.howToShare}</legend>
        {SPLITS.map((kind) => (
          <label key={kind} className="check">
            <input type="radio" name={radioName} checked={form.split === kind} onChange={() => update(withSplit(form, kind))} />
            {t.splits[kind]}
          </label>
        ))}
      </fieldset>

      <fieldset className="stack">
        <legend>{t.sharesLegend[form.split]}</legend>
        {form.split !== 'even' && <p className="hint">{t.blankHint}</p>}
        <ul className="people">
          {active.map((p) => (
            <li key={p.id}>
              {form.split === 'even' ? (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={form.sharers.includes(p.id)}
                    aria-invalid={errors[`share-${p.id}`] ? true : undefined}
                    onChange={(e) =>
                      set({ sharers: e.target.checked ? [...form.sharers, p.id] : form.sharers.filter((id) => id !== p.id) })
                    }
                  />
                  {p.name}
                </label>
              ) : (
                <NumberInput
                  kind={VALUE_KIND[form.split]}
                  label={p.name}
                  value={form.values[p.id] ?? ''}
                  error={error(`share-${p.id}`)}
                  onChange={(text) => set({ values: { ...form.values, [p.id]: text } })}
                />
              )}
              {share(p.id)}
              {form.split === 'even' && groupError(`share-${p.id}`)}
            </li>
          ))}
        </ul>
        {form.split === 'exact' && left(live.left, (n) => money(n))}
        {form.split === 'percent' && left(live.left, (n) => formatPercent(n, t.lang))}
        {groupError('sharers')}
      </fieldset>

      {groupError('form')}
      <div className="actions">
        <button type="button" onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="submit" className="primary">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

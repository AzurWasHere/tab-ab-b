import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { DateInput } from './components/DateInput'
import { Field } from './components/Field'
import { NumberInput } from './components/NumberInput'
import { CURRENCIES, formatAmount, formatNumber, type Cents, type Currency } from './domain/money'
import {
  eligible,
  errorKey,
  formErrors,
  formFrom,
  newForm,
  newLine,
  preview,
  readForm,
  withReceipt,
  withSeveral,
  withSplit,
  VALUE_KIND,
  type ExpenseForm as Form,
  type FormError,
  type LineForm,
  type RepeatChoice,
  type SplitKind,
} from './expense-form'
import { categoryName, errorText, formatDate, formatPercent, useT, type Messages } from './i18n'
import type { Refusal, RepeatFields } from './state/actions'
import type { ExpenseFields, Group } from './state/model'

const SPLITS: SplitKind[] = ['even', 'exact', 'percent', 'parts']

interface ExpenseFormProps {
  group: Group
  /** The expense being edited. Without it the form starts as `newForm`. */
  initial?: ExpenseFields
  /** How the expense may repeat; without it the repeat fields are hidden and nothing repeats. */
  repeatChoices?: RepeatChoice[]
  /** The repeat the form starts with (a series changed with its later copies). */
  initialRepeat?: RepeatFields
  submitLabel: string
  /** Makes the change; returns the refusal to show, or nothing once it is done. `repeat` is set when it repeats. */
  onSubmit: (fields: ExpenseFields, repeat?: RepeatFields) => Refusal | undefined
  onCancel: () => void
}

const message = (t: Messages, e: FormError | undefined): string | undefined =>
  !e ? undefined : e.kind === 'number' ? t.numberError(e.code, e.number) : e.kind === 'date' ? t.dateError[e.code] : errorText(t, e.refusal)

/**
 * The whole expense: description, date, category, one amount or a receipt's lines, tax and tip, currency (with the rate when foreign),
 * payers and how it is shared, with a live preview of each share and what is left to assign.
 * Errors show once saving was tried, next to their field, and follow the form as it is fixed.
 */
export function ExpenseForm({ group, initial, repeatChoices, initialRepeat, submitLabel, onSubmit, onCancel }: ExpenseFormProps) {
  const t = useT()
  const [form, setForm] = useState<Form>(() => (initial ? formFrom(initial, t.lang, initialRepeat) : newForm(group, t.lang)))
  const [submitted, setSubmitted] = useState(false)
  // A refusal only saving reveals (the expense was deleted meanwhile); cleared by any change.
  const [refused, setRefused] = useState<{ key: string; error: FormError }>()
  const [attempt, setAttempt] = useState(0)
  const ref = useRef<HTMLFormElement>(null)
  const radioName = useId()
  const amountName = useId()
  const repeatName = useId()
  const errorIds = useId()
  // The receipt line whose name gets focus after a line is added or removed; a new object each time.
  const [focusLine, setFocusLine] = useState<{ key: string }>()

  useEffect(() => {
    if (attempt) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]')?.focus()
  }, [attempt])

  useEffect(() => {
    if (focusLine) ref.current?.querySelector<HTMLElement>(`[data-line="${focusLine.key}"]`)?.focus()
  }, [focusLine])

  const update = (next: Form) => {
    setForm(next)
    setRefused(undefined)
  }
  const set = (patch: Partial<Form>) => update({ ...form, ...patch })
  const setLine = (i: number, patch: Partial<LineForm>) => set({ lines: form.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) })
  const addLine = () => {
    const line = newLine(active.map((p) => p.id))
    set({ lines: [...form.lines, line] })
    setFocusLine({ key: line.key })
  }
  /** Focus moves to the next line's name, or the previous one's when the last line goes. */
  const removeLine = (i: number) => {
    const next = form.lines[i + 1] ?? form.lines[i - 1]
    set({ lines: form.lines.filter((_, j) => j !== i) })
    if (next) setFocusLine({ key: next.key })
  }

  const { active, gone } = eligible(group, form, t.lang)
  const live = preview(group, form, t.lang)
  const errors = submitted ? { ...formErrors(group, form, t.lang), ...(refused && { [refused.key]: refused.error }) } : {}
  const error = (key: string) => message(t, errors[key])
  const foreign = form.currency !== group.currency
  const money = (cents: Cents, currency: Currency = form.currency) => formatAmount(cents, currency, t.lang)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    const { fields, repeat } = readForm(group, form, t.lang)
    const refusal = fields && onSubmit(fields, repeat)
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

  const errorId = (key: string) => `${errorIds}-${key}`
  /** The ids of the group errors shown among `keys`, for `aria-describedby`; undefined when none is shown. */
  const linked = (...keys: string[]) => keys.filter((k) => errors[k]).map(errorId).join(' ') || undefined
  /** Ties a checkbox or radio to the group errors among `keys` and marks it invalid while one shows. */
  const invalidBy = (...keys: string[]) => {
    const ids = linked(...keys)
    return { 'aria-describedby': ids, 'aria-invalid': ids ? true : undefined }
  }

  /** An error about a whole group of inputs, linked to them by `linked`; focusable so a failed save can land on it. */
  const groupError = (key: string): ReactNode =>
    error(key) && (
      <p id={errorId(key)} className="field-error" role="alert" tabIndex={-1} data-error>
        {error(key)}
      </p>
    )

  return (
    <form ref={ref} className="stack" onSubmit={submit} noValidate>
      <Field label={t.description} error={error('description')}>
        {(control) => (
          // autoFocus: the form can replace other content in an open dialog (the repeat scope question).
          <input {...control} autoFocus type="text" autoComplete="off" value={form.description} onChange={(e) => set({ description: e.target.value })} />
        )}
      </Field>
      <DateInput label={t.date} value={form.date} error={error('date')} onChange={(date) => set({ date })} />
      {gone.length > 0 && (
        <p className="hint">{t.leftBefore(gone.map((p) => `${p.name} (${formatDate(p.left ?? '', t.lang)})`).join(', '))}</p>
      )}
      {repeatChoices && (
        <fieldset className="stack">
          <legend>{t.repeat}</legend>
          <div className="choices">
            {repeatChoices.map((choice) => (
              <label key={choice} className="check">
                <input type="radio" name={repeatName} {...invalidBy('repeat')} checked={form.repeat === choice} onChange={() => set({ repeat: choice })} />
                {t.repeatChoices[choice]}
              </label>
            ))}
          </div>
          {groupError('repeat')}
          {form.repeat !== 'never' && (
            <>
              <p className="hint">{t.repeatHint}</p>
              <DateInput label={t.endDate} value={form.until} error={error('until')} onChange={(until) => set({ until })} />
            </>
          )}
        </fieldset>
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
      <fieldset className="choices">
        <legend>{t.amountFrom}</legend>
        {[false, true].map((receipt) => (
          <label key={String(receipt)} className="check">
            <input type="radio" name={amountName} checked={form.receipt === receipt} onChange={() => update(withReceipt(form, receipt))} />
            {receipt ? t.receipt : t.oneAmount}
          </label>
        ))}
      </fieldset>
      <div className="form-row">
        {!form.receipt && <NumberInput label={t.amount} value={form.amount} error={error('amount')} onChange={(amount) => set({ amount })} />}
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

      {form.receipt && (
        <>
          <fieldset className="stack" aria-describedby={linked('lines', 'amount')}>
            <legend>{t.receiptLines}</legend>
            <ol className="lines">
              {form.lines.map((line, i) => (
                <li key={line.key}>
                  <fieldset className="stack">
                    <legend>{t.line(i + 1)}</legend>
                    <div className="form-row">
                      <Field label={t.item} error={error(`line-${i}-name`)}>
                        {(control) => (
                          <input
                            {...control}
                            type="text"
                            autoComplete="off"
                            data-line={line.key}
                            value={line.name}
                            onChange={(e) => setLine(i, { name: e.target.value })}
                          />
                        )}
                      </Field>
                      <NumberInput label={t.price} value={line.price} error={error(`line-${i}-price`)} onChange={(price) => setLine(i, { price })} />
                    </div>
                    <fieldset className="choices plain">
                      <legend>{t.sharedBy}</legend>
                      {active.map((p) => (
                        <label key={p.id} className="check">
                          <input
                            type="checkbox"
                            {...invalidBy(`line-${i}-sharers`)}
                            checked={line.sharers.includes(p.id)}
                            onChange={(e) =>
                              setLine(i, { sharers: e.target.checked ? [...line.sharers, p.id] : line.sharers.filter((id) => id !== p.id) })
                            }
                          />
                          {p.name}
                        </label>
                      ))}
                    </fieldset>
                    {groupError(`line-${i}-sharers`)}
                    {form.lines.length > 1 && (
                      <div>
                        <button type="button" onClick={() => removeLine(i)}>
                          {t.removeLine(i + 1)}
                        </button>
                      </div>
                    )}
                  </fieldset>
                </li>
              ))}
            </ol>
            {groupError('lines')}
            <div>
              <button type="button" onClick={addLine}>
                {t.addLine}
              </button>
            </div>
          </fieldset>
          <div className="stack">
            <p className="hint">{t.extrasHint}</p>
            <div className="form-row">
              <NumberInput label={t.tax} allowZero value={form.tax} error={error('tax')} onChange={(tax) => set({ tax })} />
              <NumberInput label={t.tip} allowZero value={form.tip} error={error('tip')} onChange={(tip) => set({ tip })} />
            </div>
          </div>
          <p className="receipt-total">{t.receiptAmount(live.amount === undefined ? '–' : money(live.amount))}</p>
          {groupError('amount')}
        </>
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
                describedBy={linked('payers')}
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
          <input
            type="checkbox"
            checked={form.several}
            onChange={(e) =>
              update(
                withSeveral(
                  form,
                  e.target.checked,
                  !form.receipt ? form.amount : live.amount === undefined ? '' : formatNumber(live.amount, 'amount', t.lang),
                ),
              )
            }
          />
          {t.severalPayers}
        </label>
        {groupError('payers')}
      </fieldset>

      {form.receipt ? (
        live.shares && (
          <div className="stack">
            <h3>{t.eachShare}</h3>
            <ul className="people totals">
              {active
                .filter((p) => live.shares?.[p.id])
                .map((p) => (
                  <li key={p.id}>
                    <span>{p.name}</span>
                    {share(p.id)}
                  </li>
                ))}
            </ul>
          </div>
        )
      ) : (
        <>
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
                        {...invalidBy(`share-${p.id}`, 'sharers')}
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
                      describedBy={linked('sharers')}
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
        </>
      )}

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

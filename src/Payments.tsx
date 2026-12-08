import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAnnounce, useChange } from './act'
import { DateInput } from './components/DateInput'
import { Dialog } from './components/Dialog'
import { Field } from './components/Field'
import { NumberInput } from './components/NumberInput'
import { compareDates, today } from './domain/dates'
import { formatAmount, formatNumber, parseNumber } from './domain/money'
import { compareByName } from './domain/shares'
import { errorText, formatDate, parseDate, useT } from './i18n'
import type { ActionError, Refusal } from './state/actions'
import { byId, type Group, type GroupPayment, type Id, type PaymentFields } from './state/model'

type Mode = 'add' | 'edit' | 'delete'

/** The group's payments, newest first (by date, then creation): record, edit and delete with confirmation. */
export function Payments({ group }: { group: Group }) {
  const t = useT()
  const change = useChange()
  const announce = useAnnounce()
  const [editing, setEditing] = useState<{ mode: Mode; id?: Id }>()
  const addButton = useRef<HTMLButtonElement>(null)
  const payment = editing?.id === undefined ? undefined : group.payments.find((p) => p.id === editing.id)
  const open = editing?.mode === 'add' || !!payment
  const close = () => setEditing(undefined)
  const name = (id: Id) => group.people.find((p) => p.id === id)?.name ?? ''
  const money = (cents: number) => formatAmount(cents, group.currency, t.lang)
  /** The done message for a payment, in words. */
  const said = (done: (from: string, to: string, x: string) => string, p: PaymentFields) => done(name(p.from), name(p.to), money(p.amount))

  // A payment needs two people, and people in payments cannot be removed, so fewer than two means no payments.
  if (group.people.length < 2) return <p className="muted">{t.needTwoPeople}</p>

  const payments = [...group.payments].sort((a, b) => compareDates(b.date, a.date) || byId(b, a))

  const save = (action: Parameters<typeof change>[0], done: string) => {
    const refusal = change(action, done)
    if (!refusal) close()
    return refusal
  }

  const remove = (p: GroupPayment) => {
    const refusal = change({ type: 'delete-payment', group: group.id, id: p.id }, said(t.paymentDeleted, p))
    close()
    if (refusal) announce(errorText(t, refusal))
  }

  const title =
    editing?.mode === 'add' ? t.recordPayment : payment && (editing?.mode === 'edit' ? t.editPayment : t.deletePayment(name(payment.from), name(payment.to)))

  return (
    <div className="stack">
      {payments.length === 0 ? (
        <p className="muted">{t.noPayments}</p>
      ) : (
        <ul className="rows">
          {payments.map((p) => {
            const id = `payment-${p.id}`
            return (
              <li key={p.id}>
                <div id={id} className="row-text">
                  <span className="row-head">
                    <span className="row-name">{t.paymentRow(name(p.from), name(p.to))}</span>
                    <span className="row-amount">{money(p.amount)}</span>
                  </span>
                  <span className="muted">{formatDate(p.date, t.lang)}</span>
                </div>
                <div className="row-actions">
                  <button type="button" aria-describedby={id} onClick={() => setEditing({ mode: 'edit', id: p.id })}>
                    {t.edit}
                  </button>
                  <button type="button" aria-describedby={id} onClick={() => setEditing({ mode: 'delete', id: p.id })}>
                    {t.delete}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <div>
        <button ref={addButton} type="button" className="primary" onClick={() => setEditing({ mode: 'add' })}>
          {t.recordPayment}
        </button>
      </div>
      <Dialog open={open} title={title ?? ''} onClose={close} fallbackFocus={() => addButton.current}>
        {editing?.mode === 'add' && (
          <PaymentForm
            group={group}
            submitLabel={t.add}
            onCancel={close}
            onSubmit={(fields) => save({ type: 'add-payment', group: group.id, payment: fields }, said(t.paymentAdded, fields))}
          />
        )}
        {payment && editing?.mode === 'edit' && (
          <PaymentForm
            group={group}
            initial={payment}
            submitLabel={t.save}
            onCancel={close}
            onSubmit={(fields) =>
              save({ type: 'edit-payment', group: group.id, id: payment.id, payment: fields }, said(t.paymentSaved, fields))
            }
          />
        )}
        {payment && editing?.mode === 'delete' && (
          <>
            <p>{t.deletePaymentBody}</p>
            <div className="actions">
              <button type="button" onClick={close}>
                {t.cancel}
              </button>
              <button type="button" className="danger" onClick={() => remove(payment)}>
                {t.delete}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  )
}

/** Which field shows a refusal from the action layer; anything else shows under the whole form. */
const FIELD: Partial<Record<ActionError, string>> = {
  'unknown-person': 'from',
  'same-person': 'to',
  'invalid-amount': 'amount',
  'invalid-date': 'date',
}

interface PaymentFormProps {
  group: Group
  /** The payment being edited; without it the form starts with the first two people alphabetically and today. */
  initial?: PaymentFields
  submitLabel: string
  /** Makes the change; returns the refusal to show, or nothing once it is done. */
  onSubmit: (fields: PaymentFields) => Refusal | undefined
  onCancel: () => void
}

/**
 * Who paid whom, how much in the home currency, and when. Anyone can be chosen, including people who left.
 * Typed text that does not parse is shown once saving was tried; the action layer's refusals show next to their field.
 */
function PaymentForm({ group, initial, submitLabel, onSubmit, onCancel }: PaymentFormProps) {
  const t = useT()
  const people = [...group.people].sort(compareByName)
  const [from, setFrom] = useState(initial?.from ?? people[0].id)
  const [to, setTo] = useState(initial?.to ?? people[1].id)
  const [amount, setAmount] = useState(initial ? formatNumber(initial.amount, 'amount', t.lang) : '')
  const [date, setDate] = useState(formatDate(initial?.date ?? today(), t.lang))
  const [submitted, setSubmitted] = useState(false)
  // Cleared by any change, so errors follow the form as it is fixed.
  const [refusal, setRefusal] = useState<Refusal>()
  const [attempt, setAttempt] = useState(0)
  const ref = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (attempt) ref.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error]')?.focus()
  }, [attempt])

  const parsedAmount = parseNumber(amount, 'amount', t.lang)
  const parsedDate = parseDate(date, t.lang)
  const refusedAt = refusal && (FIELD[refusal.error] ?? 'form')
  const refused = (key: string) => (refusal && refusedAt === key ? errorText(t, refusal) : undefined)
  const amountError = submitted && !parsedAmount.ok ? t.numberError(parsedAmount.error, 'amount') : refused('amount')
  const dateError = submitted && !parsedDate.ok ? t.dateError[parsedDate.error] : refused('date')
  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setRefusal(undefined)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    if (parsedAmount.ok && parsedDate.ok) {
      const result = onSubmit({ from, to, amount: parsedAmount.value, date: parsedDate.value })
      if (!result) return
      setRefusal(result)
    }
    setAttempt((n) => n + 1)
  }

  const person = (label: string, key: string, value: Id, set: (id: Id) => void) => (
    <Field label={label} error={refused(key)}>
      {(control) => (
        <select {...control} value={value} onChange={(e) => edit(set)(e.target.value)}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
    </Field>
  )

  return (
    <form ref={ref} className="stack" onSubmit={submit} noValidate>
      <div className="form-row">
        {person(t.paidBy, 'from', from, setFrom)}
        {person(t.paidTo, 'to', to, setTo)}
      </div>
      <NumberInput label={t.amountIn(group.currency)} value={amount} error={amountError} onChange={edit(setAmount)} />
      <DateInput label={t.date} value={date} error={dateError} onChange={edit(setDate)} />
      {refused('form') && (
        <p className="field-error" role="alert" tabIndex={-1} data-error>
          {refused('form')}
        </p>
      )}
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

import { useState, type FormEvent } from 'react'
import {
  formatCents,
  validateExpense,
  type Expense,
  type ExpenseErrors,
  type ExpenseInput,
  type Person,
} from './tab/index.ts'

type Props = {
  people: Person[]
  /** The expense being edited, or null to add a new one. */
  expense: Expense | null
  onSave: (value: Omit<Expense, 'id'>) => void
  onCancel: () => void
}

// Error order matches the form, so the first invalid field gets focus.
const fieldIds: Record<keyof ExpenseInput, string> = {
  description: 'expense-description',
  amountText: 'expense-amount',
  paidBy: 'expense-paid-by',
  sharedWith: 'expense-shared-with',
}

export function ExpenseForm({ people, expense, onSave, onCancel }: Props) {
  const [description, setDescription] = useState(expense?.description ?? '')
  const [amountText, setAmountText] = useState(expense ? formatCents(expense.amountCents) : '')
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? '')
  // Unset ids fall back to the default: everyone ticked for a new expense.
  const [ticked, setTicked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((expense?.sharedWith ?? []).map((id) => [id, true])),
  )
  const [errors, setErrors] = useState<ExpenseErrors>({})
  const isTicked = (id: string) => ticked[id] ?? expense === null

  function submit(event: FormEvent) {
    event.preventDefault()
    const sharedWith = people.filter((p) => isTicked(p.id)).map((p) => p.id)
    const result = validateExpense({ description, amountText, paidBy, sharedWith }, people)
    if (!result.ok) {
      setErrors(result.errors)
      const first = (Object.keys(fieldIds) as (keyof ExpenseInput)[]).find((f) => result.errors[f])
      if (first === 'sharedWith') document.querySelector<HTMLInputElement>('#expense-shared-with input')?.focus()
      else if (first) document.getElementById(fieldIds[first])?.focus()
      return
    }
    onSave(result.value)
    if (expense) return
    setDescription('')
    setAmountText('')
    setPaidBy('')
    setTicked({})
    setErrors({})
    document.getElementById(fieldIds.description)?.focus()
  }

  function invalid(field: keyof ExpenseInput) {
    return errors[field]
      ? { 'aria-invalid': true, 'aria-describedby': `${fieldIds[field]}-error` }
      : {}
  }

  function error(field: keyof ExpenseInput) {
    return (
      errors[field] && (
        <p id={`${fieldIds[field]}-error`} className="error">
          {errors[field]}
        </p>
      )
    )
  }

  return (
    <form onSubmit={submit} noValidate className="card" aria-labelledby="expense-form-heading">
      <h3 id="expense-form-heading">{expense ? `Edit "${expense.description}"` : 'Add an expense'}</h3>
      <div className="field">
        <label htmlFor={fieldIds.description}>What was it for?</label>
        <input
          id={fieldIds.description}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          autoComplete="off"
          autoFocus={expense !== null}
          {...invalid('description')}
        />
        {error('description')}
      </div>
      <div className="field">
        <label htmlFor={fieldIds.amountText}>Amount</label>
        <input
          id={fieldIds.amountText}
          value={amountText}
          onChange={(e) => setAmountText(e.target.value)}
          inputMode="decimal"
          autoComplete="off"
          className="amount-input"
          {...invalid('amountText')}
        />
        {error('amountText')}
      </div>
      <div className="field">
        <label htmlFor={fieldIds.paidBy}>Paid by</label>
        <select
          id={fieldIds.paidBy}
          value={people.some((p) => p.id === paidBy) ? paidBy : ''}
          onChange={(e) => setPaidBy(e.target.value)}
          {...invalid('paidBy')}
        >
          <option value="" disabled>
            Choose who paid
          </option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {error('paidBy')}
      </div>
      <fieldset
        id={fieldIds.sharedWith}
        aria-describedby={errors.sharedWith ? `${fieldIds.sharedWith}-error` : undefined}
      >
        <legend>Shared between</legend>
        {people.map((p, i) => (
          <label key={p.id} className="check">
            <input
              type="checkbox"
              // Focus lands here on a sharer error, and not every screen reader reads a fieldset's description.
              aria-describedby={i === 0 && errors.sharedWith ? `${fieldIds.sharedWith}-error` : undefined}
              checked={isTicked(p.id)}
              onChange={(e) => setTicked({ ...ticked, [p.id]: e.target.checked })}
            />
            {p.name}
          </label>
        ))}
        {error('sharedWith')}
      </fieldset>
      <div className="actions">
        <button type="submit">{expense ? 'Save changes' : 'Add expense'}</button>
        {expense && (
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

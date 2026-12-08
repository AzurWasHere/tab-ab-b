import { useRef, useState } from 'react'
import { useAnnounce, useChange } from './act'
import { Dialog } from './components/Dialog'
import { compareDates } from './domain/dates'
import { expenseInHome } from './domain/ledger'
import { formatAmount } from './domain/money'
import { compareByName } from './domain/shares'
import { ExpenseForm } from './ExpenseForm'
import { categoryName, errorText, formatDate, useT } from './i18n'
import type { Scope } from './state/actions'
import { byId, toLedgerExpense, type Group, type GroupExpense, type Id } from './state/model'

type Mode = 'add' | 'edit' | 'delete'

// shortcut: a repeat copy is always changed alone; slice 8 asks "just this one / this and later".
const scopeOf = (e: GroupExpense): { scope?: Scope } => (e.series === undefined ? {} : { scope: 'this' })

/** The group's expenses, newest first (by date, then creation): add, edit and delete with confirmation. */
export function Expenses({ group }: { group: Group }) {
  const t = useT()
  const change = useChange()
  const announce = useAnnounce()
  const [editing, setEditing] = useState<{ mode: Mode; id?: Id }>()
  const addButton = useRef<HTMLButtonElement>(null)
  const expense = editing?.id === undefined ? undefined : group.expenses.find((e) => e.id === editing.id)
  const open = editing?.mode === 'add' || !!expense
  const close = () => setEditing(undefined)

  if (group.people.length === 0) return <p className="muted">{t.needPeople}</p>

  const expenses = [...group.expenses].sort((a, b) => compareDates(b.date, a.date) || byId(b, a))

  const remove = (e: GroupExpense) => {
    const refusal = change({ type: 'delete-expense', group: group.id, id: e.id, ...scopeOf(e) }, t.expenseDeleted(e.description))
    close()
    if (refusal) announce(errorText(t, refusal))
  }

  const title = editing?.mode === 'add' ? t.addExpense : expense && (editing?.mode === 'edit' ? t.editExpense : t.deleteExpense(expense.description))

  return (
    <div className="stack">
      {expenses.length === 0 ? (
        <p className="muted">{t.noExpenses}</p>
      ) : (
        <ul className="rows">
          {expenses.map((e) => (
            <ExpenseRow key={e.id} group={group} expense={e} onEdit={() => setEditing({ mode: 'edit', id: e.id })} onDelete={() => setEditing({ mode: 'delete', id: e.id })} />
          ))}
        </ul>
      )}
      <div>
        <button ref={addButton} type="button" className="primary" onClick={() => setEditing({ mode: 'add' })}>
          {t.addExpense}
        </button>
      </div>
      <Dialog open={open} title={title ?? ''} onClose={close} fallbackFocus={() => addButton.current}>
        {editing?.mode === 'add' && (
          <ExpenseForm
            group={group}
            submitLabel={t.add}
            onCancel={close}
            onSubmit={(fields) => {
              const refusal = change({ type: 'add-expense', group: group.id, expense: fields }, t.expenseAdded(fields.description.trim()))
              if (!refusal) close()
              return refusal
            }}
          />
        )}
        {expense && editing?.mode === 'edit' && (
          <ExpenseForm
            group={group}
            initial={expense}
            submitLabel={t.save}
            onCancel={close}
            onSubmit={(fields) => {
              const refusal = change(
                { type: 'edit-expense', group: group.id, id: expense.id, expense: fields, ...scopeOf(expense) },
                t.expenseSaved(fields.description.trim()),
              )
              if (!refusal) close()
              return refusal
            }}
          />
        )}
        {expense && editing?.mode === 'delete' && (
          <>
            <p>{t.deleteExpenseBody}</p>
            <div className="actions">
              <button type="button" onClick={close}>
                {t.cancel}
              </button>
              <button type="button" className="danger" onClick={() => remove(expense)}>
                {t.delete}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  )
}

interface ExpenseRowProps {
  group: Group
  expense: GroupExpense
  onEdit: () => void
  onDelete: () => void
}

/**
 * One expense: description, date, category, amount (and in the home currency when foreign), payers,
 * a receipt's lines on demand, and each share in the home currency.
 */
function ExpenseRow({ group, expense: e, onEdit, onDelete }: ExpenseRowProps) {
  const t = useT()
  const name = (id: Id) => group.people.find((p) => p.id === id)?.name ?? ''
  const category = group.categories.find((c) => c.id === e.category)
  const home = expenseInHome(toLedgerExpense(group, e), group.currency)
  const foreign = e.currency !== group.currency
  const money = (cents: number) => formatAmount(cents, e.currency, t.lang)
  const payers = e.payers.length === 1 ? name(e.payers[0].person) : e.payers.map((p) => `${name(p.person)} ${money(p.amount)}`).join(', ')
  const id = `expense-${e.id}`
  return (
    <li>
      <div className="row-text">
        <span className="row-head">
          <span id={id} className="row-name">
            {e.description}
          </span>
          <span className="row-amount">
            {formatAmount(e.amount, e.currency, t.lang)}
            {foreign && home.ok && <span className="muted"> ({formatAmount(home.value.amount, group.currency, t.lang)})</span>}
          </span>
        </span>
        <span className="muted">
          {formatDate(e.date, t.lang)} · {category ? categoryName(t, category) : ''}
        </span>
        <span className="muted">{t.paidByList(payers)}</span>
        {e.split.kind === 'receipt' && (
          <details className="receipt-details muted">
            <summary>{t.receiptSummary(e.split.receipt.lines.length)}</summary>
            <ul>
              {e.split.receipt.lines.map((l, i) => (
                <li key={i}>{t.receiptLine(l.name, money(l.price), l.sharers.map(name).join(', '))}</li>
              ))}
              {e.split.receipt.tax > 0 && <li>{`${t.tax}: ${money(e.split.receipt.tax)}`}</li>}
              {e.split.receipt.tip > 0 && <li>{`${t.tip}: ${money(e.split.receipt.tip)}`}</li>}
            </ul>
          </details>
        )}
        {home.ok && (
          <span className="muted">
            {t.sharesList(
              [...home.value.shares]
                .sort((a, b) => compareByName(a.person, b.person))
                .map((s) => `${s.person.name} ${formatAmount(s.amount, group.currency, t.lang)}`)
                .join(', '),
            )}
          </span>
        )}
      </div>
      <div className="row-actions">
        <button type="button" aria-describedby={id} onClick={onEdit}>
          {t.edit}
        </button>
        <button type="button" aria-describedby={id} onClick={onDelete}>
          {t.delete}
        </button>
      </div>
    </li>
  )
}

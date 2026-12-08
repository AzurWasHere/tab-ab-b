import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ExpenseForm } from './ExpenseForm.tsx'
import { formatCents, type Expense, type TabState } from './tab/index.ts'

type Props = { tab: TabState; onChange: (next: TabState) => void }

export function Expenses({ tab, onChange }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const editing = tab.expenses.find((e) => e.id === editingId) ?? null
  const nameOf = (id: string) => tab.people.find((p) => p.id === id)?.name ?? 'Unknown'

  function finishEdit(id: string) {
    flushSync(() => setEditingId(null))
    document.getElementById(`edit-${id}`)?.focus()
  }

  function save(value: Omit<Expense, 'id'>) {
    if (editing) {
      onChange({
        ...tab,
        expenses: tab.expenses.map((e) => (e.id === editing.id ? { ...value, id: editing.id } : e)),
      })
      finishEdit(editing.id)
    } else {
      onChange({ ...tab, expenses: [...tab.expenses, { ...value, id: crypto.randomUUID() }] })
    }
  }

  function remove(expense: Expense) {
    if (!window.confirm(`Delete "${expense.description}"? This can't be undone.`)) return
    if (editingId === expense.id) setEditingId(null)
    onChange({ ...tab, expenses: tab.expenses.filter((e) => e.id !== expense.id) })
    headingRef.current?.focus()
  }

  return (
    <section aria-labelledby="expenses-heading">
      <h2 id="expenses-heading" ref={headingRef} tabIndex={-1}>
        Expenses
      </h2>
      {tab.people.length === 0 ? (
        <p className="empty">Add the people in your group first, then record what they spent.</p>
      ) : (
        <ExpenseForm
          key={editing?.id ?? 'new'}
          people={tab.people}
          expense={editing}
          onSave={save}
          onCancel={() => editing && finishEdit(editing.id)}
        />
      )}
      <h3>All expenses, newest first</h3>
      {tab.expenses.length === 0 ? (
        <p className="empty">No expenses yet.</p>
      ) : (
        <ul className="list">
          {[...tab.expenses].reverse().map((expense) => (
            <li key={expense.id}>
              <div className="item-row">
                <span className="item-title">{expense.description}</span>
                <span className="amount">{formatCents(expense.amountCents)}</span>
              </div>
              <p className="meta">
                Paid by {nameOf(expense.paidBy)}. Shared by {expense.sharedWith.map(nameOf).join(', ')}.
              </p>
              <div className="actions">
                <button
                  type="button"
                  className="small"
                  id={`edit-${expense.id}`}
                  onClick={() => setEditingId(expense.id)}
                >
                  Edit<span className="visually-hidden"> {expense.description}</span>
                </button>
                <button type="button" className="small" onClick={() => remove(expense)}>
                  Delete<span className="visually-hidden"> {expense.description}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

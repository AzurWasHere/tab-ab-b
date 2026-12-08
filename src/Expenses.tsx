import { useEffect, useRef, useState } from 'react'
import { useAnnounce, useChange } from './act'
import { Dialog } from './components/Dialog'
import { compareDates } from './domain/dates'
import { expenseInHome } from './domain/ledger'
import { formatAmount } from './domain/money'
import { compareByName } from './domain/shares'
import { ExpenseFiltersForm } from './ExpenseFilters'
import { ExpenseForm } from './ExpenseForm'
import { listTotal, matchesFilters, NO_FILTERS, type FilterForm } from './expense-search'
import { categoryName, errorText, formatDate, useT } from './i18n'
import type { Scope } from './state/actions'
import { byId, toLedgerExpense, type Group, type GroupExpense, type Id, type Series } from './state/model'

type Mode = 'add' | 'edit' | 'delete'

/** The series a repeat copy belongs to; changing or deleting the copy needs a scope. */
const seriesOf = (group: Group, e: GroupExpense): Series | undefined =>
  e.series === undefined ? undefined : group.series.find((s) => s.id === e.series)

/** How long typing pauses before the listed count and total are read out, so each keystroke is not. */
const ANNOUNCE_DELAY = 800

/**
 * The group's expenses, newest first (by date, then creation): add (once or repeating), edit and delete
 * with confirmation. A repeat copy first asks whether the change is for just it or for later ones too.
 * Search and filters narrow the list (UI state only, never saved); the count and home-currency total of
 * what is listed update live and are read out once the filters settle.
 */
export function Expenses({ group }: { group: Group }) {
  const t = useT()
  const change = useChange()
  const announce = useAnnounce()
  const [editing, setEditing] = useState<{ mode: Mode; id?: Id; scope?: Scope }>()
  const addButton = useRef<HTMLButtonElement>(null)
  const expense = editing?.id === undefined ? undefined : group.expenses.find((e) => e.id === editing.id)
  const series = expense && seriesOf(group, expense)
  const open = editing?.mode === 'add' || !!expense
  const close = () => setEditing(undefined)
  const scopeOf = (): { scope?: Scope } => (series ? { scope: editing?.scope } : {})
  const later = series && editing?.scope === 'this-and-later'
  const [filters, setFilters] = useState<FilterForm>(NO_FILTERS)
  const announceTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(announceTimer.current), [])

  if (group.people.length === 0) return <p className="muted">{t.needPeople}</p>

  const expenses = [...group.expenses].sort((a, b) => compareDates(b.date, a.date) || byId(b, a))
  const listedBy = (f: FilterForm) => {
    // A person or category removed in another window filters nothing, matching what the select then shows.
    const known = {
      person: group.people.some((p) => p.id === f.person) ? f.person : '',
      category: group.categories.some((c) => c.id === f.category) ? f.category : '',
    }
    const listed = expenses.filter((e) => matchesFilters(e, { ...f, ...known }))
    const totals = listTotal(group, listed)
    return { listed, totals, said: listed.length === 0 ? t.noMatches : t.listed(listed.length, formatAmount(totals.total, group.currency, t.lang)) }
  }
  const { listed, totals, said } = listedBy(filters)
  const filter = (next: FilterForm) => {
    setFilters(next)
    const text = listedBy(next).said
    clearTimeout(announceTimer.current)
    announceTimer.current = setTimeout(() => announce(text), ANNOUNCE_DELAY)
  }

  const remove = (e: GroupExpense, scope?: Scope) => {
    const refusal = change({ type: 'delete-expense', group: group.id, id: e.id, ...(scope && { scope }) }, t.expenseDeleted(e.description))
    close()
    if (refusal) announce(errorText(t, refusal))
  }

  const title = editing?.mode === 'add' ? t.addExpense : expense && (editing?.mode === 'edit' ? t.editExpense : t.deleteExpense(expense.description))

  return (
    <div className="stack">
      {expenses.length === 0 ? (
        <p className="muted">{t.noExpenses}</p>
      ) : (
        <>
          <ExpenseFiltersForm group={group} form={filters} onChange={(patch) => filter({ ...filters, ...patch })} onClear={() => filter(NO_FILTERS)} />
          <p className="listed">{said}</p>
          {totals.skipped > 0 && <p className="hint">{t.notCounted(totals.skipped)}</p>}
        </>
      )}
      {listed.length > 0 && (
        <ul className="rows">
          {listed.map((e) => (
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
            repeatChoices={['never', 'week', 'month']}
            submitLabel={t.add}
            onCancel={close}
            onSubmit={(fields, repeat) => {
              const refusal = change(
                { type: 'add-expense', group: group.id, expense: fields, ...(repeat && { repeat }) },
                t.expenseAdded(fields.description.trim()),
              )
              if (!refusal) close()
              return refusal
            }}
          />
        )}
        {expense && series && !editing?.scope && (
          <ScopeChoice
            body={editing?.mode === 'edit' ? t.changeWhich : t.deleteWhich}
            onCancel={close}
            onChoose={(scope) => (editing?.mode === 'edit' ? setEditing({ ...editing, scope }) : remove(expense, scope))}
          />
        )}
        {expense && editing?.mode === 'edit' && (!series || editing.scope) && (
          <ExpenseForm
            group={group}
            initial={expense}
            // "Just this one" makes the copy a plain expense, so only "this and later" can change the repeat.
            repeatChoices={later ? ['week', 'month'] : undefined}
            initialRepeat={later ? { every: series.every, until: series.until } : undefined}
            submitLabel={t.save}
            onCancel={close}
            onSubmit={(fields, repeat) => {
              const refusal = change(
                { type: 'edit-expense', group: group.id, id: expense.id, expense: fields, ...scopeOf(), ...(repeat && { repeat }) },
                t.expenseSaved(fields.description.trim()),
              )
              if (!refusal) close()
              return refusal
            }}
          />
        )}
        {expense && editing?.mode === 'delete' && !series && (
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

interface ScopeChoiceProps {
  body: string
  onCancel: () => void
  onChoose: (scope: Scope) => void
}

/** Asks which copies of a repeating expense a change is for; Cancel, the safe choice, comes first and gets focus. */
function ScopeChoice({ body, onCancel, onChoose }: ScopeChoiceProps) {
  const t = useT()
  return (
    <>
      <p>{body}</p>
      <div className="actions">
        <button type="button" onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="button" onClick={() => onChoose('this')}>
          {t.justThisOne}
        </button>
        <button type="button" onClick={() => onChoose('this-and-later')}>
          {t.thisAndLater}
        </button>
      </div>
    </>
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
  const series = seriesOf(group, e)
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
        {series && <span className="muted">{t.repeats(series.every, series.until && formatDate(series.until, t.lang))}</span>}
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

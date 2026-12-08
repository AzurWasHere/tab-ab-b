import { formatAmount } from './domain/money'
import { byCategory, byMonth, type Totals } from './expense-search'
import { categoryName, formatMonth, useT } from './i18n'
import type { Group } from './state/model'

/**
 * Spending per category (largest first) and per month (newest first) for all the group's expenses, in the
 * home currency, each with its total. Expenses the ledger refuses are left out, with a note saying so.
 */
export function Summary({ group }: { group: Group }) {
  const t = useT()
  if (group.expenses.length === 0) return <p className="muted">{t.noExpenses}</p>
  const categories = byCategory(group)
  const category = (id: string) => {
    const c = group.categories.find((c) => c.id === id)
    return c ? categoryName(t, c) : ''
  }
  return (
    <div className="stack">
      {categories.skipped > 0 && <p className="hint">{t.notCounted(categories.skipped)}</p>}
      <div className="summary-tables">
        <SummaryTable group={group} caption={t.byCategory} heading={t.category} totals={categories} label={category} />
        <SummaryTable group={group} caption={t.byMonth} heading={t.month} totals={byMonth(group)} label={(m) => formatMonth(m, t.lang)} />
      </div>
    </div>
  )
}

interface SummaryTableProps {
  group: Group
  caption: string
  heading: string
  totals: Totals
  label: (key: string) => string
}

/** One row per key with its amount as text and a bar (decoration only) relative to the largest, then the total. */
function SummaryTable({ group, caption, heading, totals, label }: SummaryTableProps) {
  const t = useT()
  const money = (cents: number) => formatAmount(cents, group.currency, t.lang)
  const largest = Math.max(1, ...totals.rows.map((r) => r.amount))
  return (
    <table className="summary">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{heading}</th>
          <th scope="col">{t.amountIn(group.currency)}</th>
        </tr>
      </thead>
      <tbody>
        {totals.rows.map((r) => (
          <tr key={r.key}>
            <th scope="row">
              {label(r.key)}
              <span className="bar" aria-hidden="true" style={{ width: `${(r.amount / largest) * 100}%` }} />
            </th>
            <td>{money(r.amount)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">{t.total}</th>
          <td>{money(totals.total)}</td>
        </tr>
      </tfoot>
    </table>
  )
}

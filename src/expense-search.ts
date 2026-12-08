import { compareDates, type IsoDate } from './domain/dates'
import { expenseInHome } from './domain/ledger'
import type { Cents } from './domain/money'
import { personIds, toLedgerExpense, type Group, type GroupExpense, type Id } from './state/model'

/** What the expense list is narrowed to. Empty text, `''` ids and missing dates mean no filter. */
export interface ExpenseFilters {
  text: string
  person: Id | ''
  category: Id | ''
  /** Inclusive. */
  from?: IsoDate
  /** Inclusive. */
  to?: IsoDate
}

/** The filter form: the filters, plus the dates as typed (`from`/`to` are set only while they parse). */
export interface FilterForm extends ExpenseFilters {
  fromText: string
  toText: string
}

export const NO_FILTERS: FilterForm = { text: '', person: '', category: '', fromText: '', toText: '' }

/** Lower case with accents stripped, so "Café" and "cafe" match. */
export const normalizeText = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Whether an expense passes every filter: text in the description or a receipt line name, person paid or shares, category, dates. */
export function matchesFilters(e: GroupExpense, f: ExpenseFilters): boolean {
  const text = normalizeText(f.text.trim())
  if (text) {
    const names = e.split.kind === 'receipt' ? e.split.receipt.lines.map((l) => l.name) : []
    if (![e.description, ...names].some((s) => normalizeText(s).includes(text))) return false
  }
  if (f.person && !personIds(e).includes(f.person)) return false
  if (f.category && e.category !== f.category) return false
  if (f.from && compareDates(e.date, f.from) < 0) return false
  if (f.to && compareDates(e.date, f.to) > 0) return false
  return true
}

/** Sums by key in the home currency. Rows are in first-seen order; expenses the ledger refuses are left out and counted. */
export interface Totals {
  rows: { key: string; amount: Cents }[]
  total: Cents
  /** Expenses left out because their home amount cannot be worked out. */
  skipped: number
}

function sumBy(group: Group, expenses: GroupExpense[], keyOf: (e: GroupExpense) => string): Totals {
  const sums = new Map<string, Cents>()
  let total = 0
  let skipped = 0
  for (const e of expenses) {
    const home = expenseInHome(toLedgerExpense(group, e), group.currency)
    if (!home.ok) {
      skipped++
      continue
    }
    const key = keyOf(e)
    sums.set(key, (sums.get(key) ?? 0) + home.value.amount)
    total += home.value.amount
  }
  return { rows: [...sums].map(([key, amount]) => ({ key, amount })), total, skipped }
}

/** The total in the home currency of `expenses` (the listed ones). */
export const listTotal = (group: Group, expenses: GroupExpense[]): Totals => sumBy(group, expenses, () => '')

/** Every expense of the group by category id, largest amount first (ties in creation order of the category). */
export function byCategory(group: Group): Totals {
  const totals = sumBy(group, group.expenses, (e) => e.category)
  const order = (key: string) => group.categories.findIndex((c) => c.id === key)
  totals.rows.sort((a, b) => b.amount - a.amount || order(a.key) - order(b.key))
  return totals
}

/** Every expense of the group by month (`YYYY-MM`), newest month first. */
export function byMonth(group: Group): Totals {
  const totals = sumBy(group, group.expenses, (e) => e.date.slice(0, 7))
  totals.rows.sort((a, b) => compareDates(b.key, a.key))
  return totals
}

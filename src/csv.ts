import { compareDates } from './domain/dates'
import { expenseInHome } from './domain/ledger'
import { compareByName } from './domain/shares'
import { categoryName, type Messages } from './i18n'
import { byId, toLedgerExpense, type Group } from './state/model'

// Spreadsheet export as CSV that Excel opens directly: UTF-8 with a BOM, CRLF line ends, fields quoted
// per RFC 4180. Excel's list separator follows its locale, so English uses `,` and Spanish `;`.

const SEPARATOR = { en: ',', es: ';' } as const

/** Starts Excel reads as a formula (and tab/CR, which some readers strip before one). */
const FORMULA = /^[=+\-@\t\r]/

/** One field: a formula start is defused with a leading `'`, then the field is quoted when it holds the separator, a quote or a line break. */
export function csvCell(text: string, separator: string): string {
  const safe = FORMULA.test(text) ? `'${text}` : text
  return safe.includes(separator) || /["\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Rows as CSV file text: BOM first, every row ending in CRLF. */
export const toCsv = (rows: string[][], separator: string): string =>
  '﻿' + rows.map((row) => row.map((c) => csvCell(c, separator)).join(separator) + '\r\n').join('')

/** A whole number in units of 10^-decimals as plain digits with the language's decimal mark and no grouping, e.g. `1234.56` / `1234,56`. */
function plain(value: number, decimals: number, mark: string): string {
  const scale = 10 ** decimals
  const fraction = String(value % scale).padStart(decimals, '0')
  // Amounts keep both decimals; a rate drops trailing zeros.
  const shown = decimals === 2 ? fraction : fraction.replace(/0+$/, '')
  return shown ? `${Math.floor(value / scale)}${mark}${shown}` : String(Math.floor(value / scale))
}

/**
 * A group's expenses as CSV in `t`'s language, oldest first: date (YYYY-MM-DD), description, category,
 * amount, currency, rate, amount in the home currency, payers with amounts (expense currency), then each
 * person's share in the home currency, one column per person in name order (empty when not in the expense).
 */
export function expensesCsv(group: Group, t: Messages): string {
  const separator = SEPARATOR[t.lang]
  const mark = t.lang === 'es' ? ',' : '.'
  const money = (cents: number) => plain(cents, 2, mark)
  const people = [...group.people].sort(compareByName)
  const nameOf = (id: string) => group.people.find((p) => p.id === id)?.name ?? ''
  const { csv } = t
  const header = [
    csv.date,
    csv.description,
    csv.category,
    csv.amount,
    csv.currency,
    csv.rate,
    csv.home(group.currency),
    csv.paidBy,
    ...people.map((p) => csv.share(p.name, group.currency)),
  ]
  const expenses = [...group.expenses].sort((a, b) => compareDates(a.date, b.date) || byId(a, b))
  const rows = expenses.map((e) => {
    const home = expenseInHome(toLedgerExpense(group, e), group.currency)
    const shares = new Map(home.ok ? home.value.shares.map((s) => [s.person.id, s.amount]) : [])
    const category = group.categories.find((c) => c.id === e.category)
    return [
      e.date,
      e.description,
      category ? categoryName(t, category) : '',
      money(e.amount),
      e.currency,
      e.rate === undefined || e.currency === group.currency ? '' : plain(e.rate, 6, mark),
      home.ok ? money(home.value.amount) : '',
      e.payers.map((p) => `${nameOf(p.person)}: ${money(p.amount)}`).join('; '),
      ...people.map((p) => {
        const amount = shares.get(p.id)
        return amount === undefined ? '' : money(amount)
      }),
    ]
  })
  return toCsv([header, ...rows], separator)
}

import type { Cents, Currency, Result } from '../domain/money'
import type { IsoDate } from '../domain/dates'
import type { Person, Rate, Share } from '../domain/shares'
import { balances, type Expense, type ExpenseError, type Member, type Payment } from '../domain/ledger'

/**
 * A generated id: sorts in creation order as a plain string and is unique across windows.
 * Repeat copies are the exception: `<series id>:<date>`, so regeneration always gives a copy the same id.
 */
export type Id = string

export const BUILTIN_CATEGORIES = ['food', 'travel', 'housing', 'fun', 'other'] as const
export type BuiltinCategory = (typeof BUILTIN_CATEGORIES)[number]
export const BUILTIN_NAMES: Record<BuiltinCategory, string> = {
  food: 'Food',
  travel: 'Travel',
  housing: 'Housing',
  fun: 'Fun',
  other: 'Other',
}

export interface Category {
  id: Id
  name: string
  /** Set on the five starting categories until renamed, so the UI can translate them. `other` is never renamed or deleted. */
  builtin?: BuiltinCategory
}

/** How an expense is shared, with people referenced by id. Values as in the domain `Split` (ADR 0002). */
export type SplitData =
  | { kind: 'even'; people: Id[] }
  | { kind: 'exact' | 'percent' | 'parts'; values: { person: Id; value: number }[] }
  | { kind: 'receipt'; receipt: { lines: { name: string; price: Cents; sharers: Id[] }[]; tax: Cents; tip: Cents } }

/** What the user enters for an expense. Amounts are in `currency`; `rate` (millionths) only when it is not the home currency. */
export interface ExpenseFields {
  description: string
  date: IsoDate
  category: Id
  amount: Cents
  currency: Currency
  rate?: Rate
  payers: { person: Id; amount: Cents }[]
  split: SplitData
}

export interface GroupExpense extends ExpenseFields {
  id: Id
  /** Set only on an untouched repeat copy, which always equals its series template on its date. */
  series?: Id
}

/**
 * A repeating expense. It starts on `template.date`; copies due up to today are created as
 * expenses. `skipped` lists dates whose copy was deleted or edited alone, so they are never re-created.
 */
export interface Series {
  id: Id
  template: ExpenseFields
  every: 'week' | 'month'
  until?: IsoDate
  skipped: IsoDate[]
}

/** A payment in the home currency. */
export interface PaymentFields {
  from: Id
  to: Id
  amount: Cents
  date: IsoDate
}

export interface GroupPayment extends PaymentFields {
  id: Id
}

/** Every list is kept sorted by id, that is in creation order. */
export interface Group {
  id: Id
  name: string
  currency: Currency
  people: Member[]
  categories: Category[]
  expenses: GroupExpense[]
  series: Series[]
  payments: GroupPayment[]
}

export interface Data {
  groups: Group[]
}

export const LISTS = ['people', 'categories', 'expenses', 'series', 'payments'] as const
export type ListKey = (typeof LISTS)[number]

/** One saved change to one entity, enough to undo (`before`) or redo (`after`) it. */
export type Change =
  | { group: Id; key: 'group'; before: Group | null; after: Group | null }
  | { group: Id; key: 'head'; before: GroupHead; after: GroupHead }
  | { group: Id; key: ListKey; id: Id; before: { id: Id } | null; after: { id: Id } | null }
export type GroupHead = Pick<Group, 'name' | 'currency'>

/** A change as the history shows it: a code the UI translates (the action type, `undo` or `redo`) and its parameters. */
export interface LogEntry {
  code: string
  params: Record<string, string | number>
}

export interface Step extends LogEntry {
  changes: Change[]
}

export interface HistoryEntry extends LogEntry {
  /** Milliseconds since the epoch. */
  time: number
}

/** Everything saved under the data key. */
export interface Saved {
  version: 1
  data: Data
  undo: Step[]
  redo: Step[]
  /** Newest first. */
  history: HistoryEntry[]
}

export const LANGUAGES = ['en', 'es'] as const
export type Language = (typeof LANGUAGES)[number]
export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

/** Not undoable and not in history. */
export interface Settings {
  language: Language
  theme: Theme
  group: Id | null
}

export const byId = (a: { id: Id }, b: { id: Id }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Ids from the clock in base 36, a counter for the same millisecond, and a random tail for other windows. */
export function idMaker(now: () => number = Date.now, random: () => number = Math.random): () => Id {
  let last = 0
  let count = 0
  return () => {
    const time = Math.max(now(), last)
    count = time === last ? count + 1 : 0
    last = time
    const tail = Math.floor(random() * 36 ** 4).toString(36).padStart(4, '0')
    return time.toString(36).padStart(9, '0') + count.toString(36).padStart(4, '0') + tail
  }
}

export const copyId = (series: Id, date: IsoDate): Id => `${series}:${date}`

/** Every person id an expense names: payers, then sharers. */
export function personIds(fields: ExpenseFields): Id[] {
  const { split } = fields
  const sharers =
    split.kind === 'receipt'
      ? split.receipt.lines.flatMap((line) => line.sharers)
      : split.kind === 'even'
        ? split.people
        : split.values.map((v) => v.person)
  return [...fields.payers.map((p) => p.person), ...sharers]
}

function lookup(group: Group): (id: Id) => Person {
  const people = new Map<Id, Person>(group.people.map((p) => [p.id, { id: p.id, name: p.name }]))
  return (id) => people.get(id) ?? { id, name: '' }
}

function toLedger(fields: ExpenseFields, person: (id: Id) => Person): Expense {
  const { split } = fields
  return {
    date: fields.date,
    amount: fields.amount,
    currency: fields.currency,
    rate: fields.rate,
    payers: fields.payers.map((p) => ({ person: person(p.person), amount: p.amount })),
    split:
      split.kind === 'receipt'
        ? {
            kind: 'receipt',
            receipt: {
              lines: split.receipt.lines.map((l) => ({ name: l.name, price: l.price, sharers: l.sharers.map(person) })),
              tax: split.receipt.tax,
              tip: split.receipt.tip,
            },
          }
        : split.kind === 'even'
          ? { kind: 'even', people: split.people.map(person) }
          : { kind: split.kind, values: split.values.map((v) => ({ person: person(v.person), value: v.value })) },
  }
}

/** The ledger `Expense` (ADR 0008) with people's current names, for the slice 1–2 engines. */
export const toLedgerExpense = (group: Group, fields: ExpenseFields): Expense => toLedger(fields, lookup(group))

/** `group.expenses` as ledger expenses, same order. */
export function ledgerExpenses(group: Group): Expense[] {
  const person = lookup(group)
  return group.expenses.map((e) => toLedger(e, person))
}

/** `group.payments` as ledger payments, same order. */
export function ledgerPayments(group: Group): Payment[] {
  const person = lookup(group)
  return group.payments.map((p) => ({ from: person(p.from), to: person(p.to), amount: p.amount, date: p.date }))
}

/** Balances in the home currency; an error's `at` is an index into `group.expenses`. */
export function groupBalances(group: Group): Result<Share[], ExpenseError> {
  const person = lookup(group)
  return balances(
    group.people.map((p) => person(p.id)),
    ledgerExpenses(group),
    ledgerPayments(group),
    group.currency,
  )
}

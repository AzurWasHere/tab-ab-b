import { fail, ok, type Cents, type Currency, type Result } from './money'
import {
  checkPayers,
  compareByName,
  convertAmount,
  convertShares,
  splitAmount,
  splitReceipt,
  type ConvertError,
  type Person,
  type Rate,
  type Receipt,
  type ReceiptError,
  type Share,
  type Split,
  type SplitError,
} from './shares'
import { isValidDate, type IsoDate } from './dates'

/** The minimal expense the ledger needs. Amounts are in the expense currency. */
export interface Expense {
  date: IsoDate
  amount: Cents
  currency: Currency
  /** Required when `currency` is not the home currency; ignored otherwise. */
  rate?: Rate
  payers: Share[]
  /** For a receipt, `amount` must equal lines + tax + tip. */
  split: Split | { kind: 'receipt'; receipt: Receipt }
}

/** An expense in the home currency: payers and shares each add up to `amount`. */
export interface HomeExpense {
  amount: Cents
  payers: Share[]
  shares: Share[]
}

export type ExpenseError = SplitError | ReceiptError | ConvertError | 'amount-mismatch' | 'missing-rate'

/** Shares an expense in its own currency, then converts total, shares and payers to the home currency. */
export function expenseInHome(expense: Expense, home: Currency): Result<HomeExpense, ExpenseError> {
  const { amount, split } = expense
  let shares: Share[]
  if (split.kind === 'receipt') {
    const receipt = splitReceipt(split.receipt)
    if (!receipt.ok) return receipt
    if (receipt.value.amount !== amount) return fail('amount-mismatch')
    shares = receipt.value.shares
  } else {
    const shared = splitAmount(amount, split)
    if (!shared.ok) return shared
    shares = shared.value
  }
  const payers = checkPayers(amount, expense.payers)
  if (!payers.ok) return payers
  if (expense.currency === home) return ok({ amount, payers: payers.value, shares })
  if (expense.rate === undefined) return fail('missing-rate')
  const total = convertAmount(amount, expense.rate)
  if (!total.ok) return total
  // Shares and payers each add up to `amount`, so each converts to `total`.
  const homeShares = convertShares(shares, expense.rate)
  if (!homeShares.ok) return homeShares
  const homePayers = convertShares(payers.value, expense.rate)
  if (!homePayers.ok) return homePayers
  return ok({ amount: total.value, payers: homePayers.value, shares: homeShares.value })
}

/** Money moved from one person to another, in the home currency. */
export interface Transfer {
  from: Person
  to: Person
  amount: Cents
}

export interface Payment extends Transfer {
  date: IsoDate
}

/**
 * Each person's balance in the home currency: positive is owed, negative owes. Balances add up
 * to zero. `people` come back in their order with zero balances included; anyone else in an
 * expense or payment is added after them. An expense error carries the expense index in `at`.
 */
export function balances(
  people: Person[],
  expenses: Expense[],
  payments: Payment[],
  home: Currency,
): Result<Share[], ExpenseError> {
  const totals = new Map<string, Share>(people.map((person) => [person.id, { person, amount: 0 }]))
  const add = (person: Person, amount: Cents) => {
    const total = totals.get(person.id)
    if (total) total.amount += amount
    else totals.set(person.id, { person, amount })
  }
  for (const [i, expense] of expenses.entries()) {
    const result = expenseInHome(expense, home)
    if (!result.ok) return fail(result.error, i)
    for (const payer of result.value.payers) add(payer.person, payer.amount)
    for (const share of result.value.shares) add(share.person, -share.amount)
  }
  for (const payment of payments) {
    add(payment.from, payment.amount)
    add(payment.to, -payment.amount)
  }
  return ok([...totals.values()])
}

/**
 * Who pays whom to even out balances: repeatedly the person who owes the most pays the person
 * owed the most the smaller of the two amounts. Equal amounts are taken alphabetically.
 */
export function settleUp(balances: Share[]): Transfer[] {
  const open = balances.filter((b) => b.amount !== 0).map((b) => ({ ...b }))
  // sign -1 picks the largest debt, sign 1 the largest credit.
  const largest = (sign: number) =>
    open
      .filter((b) => sign * b.amount > 0)
      .sort((a, b) => sign * (b.amount - a.amount) || compareByName(a.person, b.person))[0]
  const transfers: Transfer[] = []
  for (;;) {
    const debtor = largest(-1)
    const creditor = largest(1)
    if (!debtor || !creditor) return transfers
    const amount = Math.min(-debtor.amount, creditor.amount)
    debtor.amount += amount
    creditor.amount -= amount
    transfers.push({ from: debtor.person, to: creditor.person, amount })
  }
}

/** A person with the date they left, if they did. */
export interface Member extends Person {
  left?: IsoDate
}

/** Everyone an expense names: payers, sharers and receipt-line sharers, including any given 0. */
export function peopleIn(expense: Expense): Person[] {
  const { split } = expense
  const sharers =
    split.kind === 'receipt'
      ? split.receipt.lines.flatMap((line) => line.sharers)
      : split.kind === 'even'
        ? split.people
        : split.values.map((v) => v.person)
  return [...expense.payers.map((p) => p.person), ...sharers]
}

const isIn = (person: Person, expense: Expense): boolean => peopleIn(expense).some((p) => p.id === person.id)

/**
 * Refuses an expense dated after the day someone in it left (the same day is allowed).
 * `at` is that person's index in `members`.
 */
export function checkExpensePeople(expense: Expense, members: Member[]): Result<true, 'person-left'> {
  const at = members.findIndex((m) => m.left !== undefined && m.left < expense.date && isIn(m, expense))
  return at >= 0 ? fail('person-left', at) : ok(true)
}

/**
 * Whether `person` can be marked as left on `date`: refused if they are in an expense dated after it.
 * `at` is the index of the first such expense.
 */
export function checkLeaveDate(
  person: Person,
  date: IsoDate,
  expenses: Expense[],
): Result<true, 'invalid-date' | 'in-later-expense'> {
  if (!isValidDate(date)) return fail('invalid-date')
  const at = expenses.findIndex((e) => e.date > date && isIn(person, e))
  return at >= 0 ? fail('in-later-expense', at) : ok(true)
}

/**
 * A person can be removed only when no expense and no payment names them. Otherwise the error
 * says where they appear first (expenses before payments), with both counts.
 */
export function checkRemovePerson(
  person: Person,
  expenses: Expense[],
  payments: Payment[],
): { ok: true } | { ok: false; error: 'in-expenses' | 'in-payments'; expenses: number; payments: number } {
  const inExpenses = expenses.filter((e) => isIn(person, e)).length
  const inPayments = payments.filter((p) => p.from.id === person.id || p.to.id === person.id).length
  if (inExpenses > 0) return { ok: false, error: 'in-expenses', expenses: inExpenses, payments: inPayments }
  if (inPayments > 0) return { ok: false, error: 'in-payments', expenses: inExpenses, payments: inPayments }
  return { ok: true }
}

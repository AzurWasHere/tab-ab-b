import {
  nameKey,
  validateDescription,
  validateName,
  type Expense,
  type Person,
  type Result,
  type TabState,
} from './model.ts'
import { formatCents, isValidCents, MAX_CENTS, parseAmount } from './money.ts'

export type ExpenseInput = {
  description: string
  amountText: string
  paidBy: string
  sharedWith: string[]
}

export type ExpenseErrors = Partial<Record<keyof ExpenseInput, string>>

/** Validates the expense form. The caller adds the `id` (new or kept on edit). */
export function validateExpense(
  input: ExpenseInput,
  people: Person[],
): { ok: true; value: Omit<Expense, 'id'> } | { ok: false; errors: ExpenseErrors } {
  const ids = new Set(people.map((p) => p.id))
  const errors: ExpenseErrors = {}
  const description = validateDescription(input.description)
  if (!description.ok) errors.description = description.error
  const amount = parseAmount(input.amountText)
  if (!amount.ok) errors.amountText = amount.error
  if (!ids.has(input.paidBy)) errors.paidBy = 'Choose who paid.'
  if (input.sharedWith.length === 0) {
    errors.sharedWith = 'Choose at least one person to share it with.'
  } else if (
    input.sharedWith.some((id) => !ids.has(id)) ||
    new Set(input.sharedWith).size !== input.sharedWith.length
  ) {
    errors.sharedWith = 'Choose each person to share it with once, from the group.'
  }
  if (!description.ok || !amount.ok || Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: {
      description: description.value,
      amountCents: amount.value,
      paidBy: input.paidBy,
      sharedWith: [...input.sharedWith],
    },
  }
}

/** Reads saved text (localStorage or a backup file) into a valid state. */
export function parseTabText(text: string): Result<TabState> {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'This is not Tab data: it is not valid JSON.' }
  }
  return parseTabData(data)
}

/**
 * Validates a whole saved state. Never throws. Returns a fresh copy holding only
 * known fields, or a plain-words error naming the first problem.
 */
export function parseTabData(data: unknown): Result<TabState> {
  try {
    return parse(data)
  } catch {
    return { ok: false, error: 'This Tab data could not be read.' }
  }
}

function fail(error: string): Result<TabState> {
  return { ok: false, error }
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function isId(x: unknown): x is string {
  return typeof x === 'string' && x !== ''
}

function parse(data: unknown): Result<TabState> {
  if (!isRecord(data)) return fail('This is not Tab data: expected a JSON object.')
  if (data.version === undefined) return fail('This Tab data has no version number.')
  if (data.version !== 1) return fail('This Tab data has an unknown version; expected version 1.')
  if (!Array.isArray(data.people)) return fail('This Tab data has no list of people.')
  if (!Array.isArray(data.expenses)) return fail('This Tab data has no list of expenses.')

  // Sets and maps keep each duplicate check O(1); a 1 MB backup holds ~30k people.
  const people: Person[] = []
  const personIds = new Set<string>()
  const peopleByName = new Map<string, Person>()
  for (const [i, raw] of data.people.entries()) {
    const label = `Person ${i + 1}`
    if (!isRecord(raw)) return fail(`${label} is not a valid entry.`)
    if (!isId(raw.id)) return fail(`${label} has no id.`)
    if (personIds.has(raw.id)) return fail(`${label} has the same id as another person.`)
    if (typeof raw.name !== 'string') return fail(`${label} has no name.`)
    const twin = peopleByName.get(nameKey(raw.name))
    const name = validateName(raw.name, twin ? [twin] : [])
    if (!name.ok) return fail(`${label} has an invalid name. ${name.error}`)
    const person = { id: raw.id, name: name.value }
    people.push(person)
    personIds.add(person.id)
    peopleByName.set(nameKey(person.name), person)
  }

  const expenses: Expense[] = []
  const expenseIds = new Set<string>()
  for (const [i, raw] of data.expenses.entries()) {
    let label = `Expense ${i + 1}`
    if (!isRecord(raw)) return fail(`${label} is not a valid entry.`)
    if (!isId(raw.id)) return fail(`${label} has no id.`)
    if (expenseIds.has(raw.id)) return fail(`${label} has the same id as another expense.`)
    if (typeof raw.description !== 'string') return fail(`${label} has no description.`)
    const description = validateDescription(raw.description)
    if (!description.ok) return fail(`${label} has an invalid description. ${description.error}`)
    label += ` ("${description.value}")`
    if (!isValidCents(raw.amountCents)) {
      return fail(`${label} has an invalid amount: it must be from 0.01 to ${formatCents(MAX_CENTS)}.`)
    }
    if (!isId(raw.paidBy) || !personIds.has(raw.paidBy)) {
      return fail(`${label} is paid by someone who is not in the group.`)
    }
    if (!Array.isArray(raw.sharedWith)) return fail(`${label} has no list of people sharing it.`)
    if (raw.sharedWith.length === 0) return fail(`${label} is not shared with anyone.`)
    const seen = new Set<string>()
    for (const id of raw.sharedWith) {
      if (!isId(id) || !personIds.has(id)) return fail(`${label} is shared with someone who is not in the group.`)
      if (seen.has(id)) return fail(`${label} lists the same person twice.`)
      seen.add(id)
    }
    const sharedWith = [...seen]
    expenseIds.add(raw.id)
    expenses.push({
      id: raw.id,
      description: description.value,
      amountCents: raw.amountCents,
      paidBy: raw.paidBy,
      sharedWith,
    })
  }

  return { ok: true, value: { version: 1, people, expenses } }
}

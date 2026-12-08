export type Person = { id: string; name: string }

export type Expense = {
  id: string
  description: string
  amountCents: number
  paidBy: string
  sharedWith: string[]
}

export type TabState = { version: 1; people: Person[]; expenses: Expense[] }

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export const MAX_NAME_LENGTH = 50
export const MAX_DESCRIPTION_LENGTH = 100

export function emptyTab(): TabState {
  return { version: 1, people: [], expenses: [] }
}

export function normalizeName(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}

/** The form names are compared in: normalized, then lower-cased. */
export function nameKey(name: string): string {
  return normalizeName(name).toLowerCase()
}

/** Random 32-hex-digit id. Unlike crypto.randomUUID, works outside secure contexts (plain http). */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

// Plain code-unit order of lower-cased names: deterministic in every browser.
export function compareNames(a: string, b: string): number {
  const x = nameKey(a)
  const y = nameKey(b)
  return x < y ? -1 : x > y ? 1 : 0
}

/** Checks a name for a new person; returns the normalized name to store. */
export function validateName(text: string, people: Person[]): Result<string> {
  const name = normalizeName(text)
  if (name === '') return { ok: false, error: "Name can't be blank." }
  if ([...name].length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.` }
  }
  const twin = people.find((p) => nameKey(p.name) === nameKey(name))
  if (twin) return { ok: false, error: `There is already someone called "${twin.name}".` }
  return { ok: true, value: name }
}

/** Checks an expense description; returns the trimmed description to store. */
export function validateDescription(text: string): Result<string> {
  const description = text.trim()
  if (description === '') return { ok: false, error: "Description can't be blank." }
  if ([...description].length > MAX_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`,
    }
  }
  return { ok: true, value: description }
}

/** Trims and collapses inner whitespace to one space. Store names in this form. */
export const normalizeName = (name: string): string => name.trim().replace(/\s+/g, ' ')

// Same rules as compareByName: capitals ignored, accents count.
const collator = new Intl.Collator('en', { sensitivity: 'accent' })

/** Whether two names clash for uniqueness of groups, people and categories. */
export const sameName = (a: string, b: string): boolean => collator.compare(normalizeName(a), normalizeName(b)) === 0

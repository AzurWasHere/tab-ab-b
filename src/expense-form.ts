import { today, type IsoDate } from './domain/dates'
import type { Member } from './domain/ledger'
import { formatNumber, parseNumber, type Cents, type Currency, type NumberError, type NumberKind } from './domain/money'
import { compareByName, convertAmount, convertShares, splitAmount, type Split } from './domain/shares'
import { formatDate, parseDate } from './i18n'
import { checkExpense, type Refusal } from './state/actions'
import type { ExpenseFields, Group, Id, Language } from './state/model'

export type SplitKind = 'even' | 'exact' | 'percent' | 'parts'

/** What each split kind's typed values mean (ADR 0002). */
export const VALUE_KIND: Record<Exclude<SplitKind, 'even'>, NumberKind> = { exact: 'amount', percent: 'percent', parts: 'parts' }

/**
 * The expense form as typed. Numbers and the date are text in the current language (ADR 0020);
 * everything is read into `ExpenseFields` only on save, by `readForm`.
 */
export interface ExpenseForm {
  description: string
  date: string
  category: Id
  amount: string
  currency: Currency
  /** 1 `currency` = rate home; used only when `currency` is not the home currency. */
  rate: string
  /** False: `payer` pays the whole amount. True: each person's amount in `paid`, blank for anyone who did not pay. */
  several: boolean
  payer: Id
  paid: Record<Id, string>
  split: SplitKind
  /** Who shares an even split. */
  sharers: Id[]
  /** Each person's exact amount, percentage or parts; blank for anyone not sharing. */
  values: Record<Id, string>
}

/** An error to show, kept as codes so it follows the language (ADR 0019). */
export type FormError =
  | { kind: 'number'; code: NumberError; number: NumberKind }
  | { kind: 'date'; code: 'empty' | 'invalid-date' }
  | { kind: 'refusal'; refusal: Pick<Refusal, 'error' | 'counts'> }

/**
 * Errors by where they show: `description`, `date`, `amount`, `rate`, `payer` (the one-payer
 * choice), `paid-<person>` and `share-<person>` (a person's input), `payers` and `sharers` (the
 * whole group of inputs), or `form` (anything else).
 */
export type FormErrors = Record<string, FormError>

const refusal = (error: Refusal['error']): FormError => ({ kind: 'refusal', refusal: { error } })
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/** The group's people, alphabetical, split into who can be in an expense on the typed date and who had left before it. */
export function eligible(group: Group, form: Pick<ExpenseForm, 'date'>, lang: Language): { active: Member[]; gone: Member[] } {
  const date = parseDate(form.date, lang)
  const people = [...group.people].sort(compareByName)
  const isGone = (p: Member) => date.ok && p.left !== undefined && p.left < date.value
  return { active: people.filter((p) => !isGone(p)), gone: people.filter(isGone) }
}

/** A new expense: today, category Other, the home currency, paid by the first person, shared evenly by everyone there. */
export function newForm(group: Group, lang: Language, date: IsoDate = today()): ExpenseForm {
  const form = { date: formatDate(date, lang) }
  const { active } = eligible(group, form, lang)
  return {
    ...form,
    description: '',
    category: group.categories.find((c) => c.builtin === 'other')?.id ?? group.categories[0]?.id ?? '',
    amount: '',
    currency: group.currency,
    rate: '',
    several: false,
    payer: active[0]?.id ?? '',
    paid: {},
    split: 'even',
    sharers: group.people.map((p) => p.id),
    values: {},
  }
}

/** A saved expense as the form shows it, in the current language. */
export function formFrom(fields: ExpenseFields, lang: Language): ExpenseForm {
  const { split } = fields
  const values = 'values' in split ? split.values : []
  return {
    description: fields.description,
    date: formatDate(fields.date, lang),
    category: fields.category,
    amount: formatNumber(fields.amount, 'amount', lang),
    currency: fields.currency,
    rate: fields.rate === undefined ? '' : formatNumber(fields.rate, 'rate', lang),
    several: fields.payers.length > 1,
    payer: fields.payers[0]?.person ?? '',
    paid: Object.fromEntries(fields.payers.map((p) => [p.person, formatNumber(p.amount, 'amount', lang)])),
    // shortcut: a receipt opens as an even split of its line sharers; slice 7 adds the receipt mode.
    split: split.kind === 'receipt' ? 'even' : split.kind,
    sharers:
      split.kind === 'even'
        ? split.people
        : split.kind === 'receipt'
          ? [...new Set(split.receipt.lines.flatMap((l) => l.sharers))]
          : values.map((v) => v.person),
    values:
      split.kind === 'receipt' || split.kind === 'even'
        ? {}
        : Object.fromEntries(values.map((v) => [v.person, formatNumber(v.value, VALUE_KIND[split.kind], lang)])),
  }
}

/** Switches how the expense is shared. Typed values mean something else in another kind, so they start over; parts start at 1 each. */
export function withSplit(form: ExpenseForm, split: SplitKind): ExpenseForm {
  const values = split === 'parts' ? Object.fromEntries(form.sharers.map((id) => [id, '1'])) : {}
  return { ...form, split, values }
}

/** Switches between one payer and several; going to several starts with the one payer paying the whole amount. */
export function withSeveral(form: ExpenseForm, several: boolean): ExpenseForm {
  return { ...form, several, paid: several && form.payer ? { [form.payer]: form.amount } : form.paid }
}

/**
 * Reads the typed form into `ExpenseFields` for the action layer, which does the real validation.
 * Only people there on the typed date are read. Returns the fields, or the typing errors found.
 */
export function readForm(group: Group, form: ExpenseForm, lang: Language): { fields?: ExpenseFields; errors: FormErrors } {
  const errors: FormErrors = {}
  const number = (key: string, text: string, kind: NumberKind): number => {
    const parsed = parseNumber(text, kind, lang)
    if (parsed.ok) return parsed.value
    errors[key] = { kind: 'number', code: parsed.error, number: kind }
    return 0
  }
  if (!form.description.trim()) errors.description = refusal('missing-description')
  const date = parseDate(form.date, lang)
  if (!date.ok) errors.date = { kind: 'date', code: date.error }
  const amount = number('amount', form.amount, 'amount')
  const foreign = form.currency !== group.currency
  const rate = foreign ? number('rate', form.rate, 'rate') : undefined
  const { active } = eligible(group, form, lang)
  const typed = (record: Record<Id, string>) => active.filter((p) => record[p.id]?.trim())

  let payers: ExpenseFields['payers']
  if (form.several) {
    payers = typed(form.paid).map((p) => ({ person: p.id, amount: number(`paid-${p.id}`, form.paid[p.id], 'amount') }))
  } else {
    if (!active.some((p) => p.id === form.payer)) {
      errors.payer = refusal(group.people.some((p) => p.id === form.payer) ? 'person-left' : 'payers-no-people')
    }
    payers = [{ person: form.payer, amount }]
  }
  const kind = form.split
  const split: ExpenseFields['split'] =
    kind === 'even'
      ? { kind, people: active.filter((p) => form.sharers.includes(p.id)).map((p) => p.id) }
      : {
          kind,
          values: typed(form.values).map((p) => ({ person: p.id, value: number(`share-${p.id}`, form.values[p.id], VALUE_KIND[kind]) })),
        }

  if (Object.keys(errors).length > 0 || !date.ok) return { errors }
  const fields: ExpenseFields = {
    description: form.description,
    date: date.value,
    category: form.category,
    amount,
    currency: form.currency,
    ...(rate === undefined ? {} : { rate }),
    payers,
    split,
  }
  return { fields, errors }
}

/** Where the action layer's refusal of `fields` shows in the form; `at` points at the person (ADR 0007, 0015). */
export function errorKey(r: Pick<Refusal, 'error' | 'at'>, fields: ExpenseFields, group: Group, several: boolean): string {
  const { split } = fields
  const values = 'values' in split ? split.values : []
  const sharers = split.kind === 'even' ? split.people : values.map((v) => v.person)
  switch (r.error) {
    case 'missing-description':
      return 'description'
    case 'invalid-date':
      return 'date'
    case 'invalid-amount':
    case 'amount-mismatch':
      return 'amount'
    case 'missing-rate':
    case 'invalid-rate':
    case 'too-large':
      return fields.rate === undefined ? 'amount' : 'rate'
    case 'invalid-value':
      return r.at !== undefined && values[r.at] ? `share-${values[r.at].person}` : 'sharers'
    case 'no-people':
    case 'duplicate-person':
    case 'sum-mismatch':
      return 'sharers'
    case 'person-left': {
      const id = r.at === undefined ? undefined : group.people[r.at]?.id
      if (id && sharers.includes(id)) return `share-${id}`
      if (id && several) return `paid-${id}`
      return several ? 'payers' : 'payer'
    }
  }
  if (r.error.startsWith('payers-')) {
    if (!several) return 'payer'
    const id = r.at === undefined ? undefined : fields.payers[r.at]?.person
    return id && r.error !== 'payers-duplicate-person' ? `paid-${id}` : 'payers'
  }
  return 'form'
}

/** Typing errors, or else the action layer's refusal of the fields: what saving would say now. */
export function formErrors(group: Group, form: ExpenseForm, lang: Language): FormErrors {
  const { fields, errors } = readForm(group, form, lang)
  if (!fields) return errors
  const checked = checkExpense(group, fields)
  return checked.ok ? {} : { [errorKey(checked, fields, group, form.several)]: { kind: 'refusal', refusal: checked } }
}

export interface Preview {
  /** Each sharer's share in the expense currency, and in the home currency when foreign; absent until it can be worked out. */
  shares?: Record<Id, { amount: Cents; home?: Cents }>
  /** The amount in the home currency, when foreign and the rate is valid. */
  home?: Cents
  /** Left to assign, negative when over: cents for exact amounts, hundredths of a percent for percentages. */
  left?: number
  /** Left to assign between several payers, in cents; negative when over. */
  paidLeft?: Cents
}

/** What the form adds up to so far, with the slice 1 engine, so sums can be fixed before saving. */
export function preview(group: Group, form: ExpenseForm, lang: Language): Preview {
  const read = (text: string | undefined, kind: NumberKind) => {
    const parsed = parseNumber(text ?? '', kind, lang)
    return parsed.ok ? parsed.value : undefined
  }
  const { active } = eligible(group, form, lang)
  const typed = (record: Record<Id, string>, kind: NumberKind) =>
    active.filter((p) => record[p.id]?.trim()).map((person) => ({ person, value: read(record[person.id], kind) }))
  const total = (list: { value?: number }[]) => sum(list.map((v) => v.value ?? 0))
  const out: Preview = {}
  const values = form.split === 'even' ? [] : typed(form.values, VALUE_KIND[form.split])
  if (form.split === 'percent') out.left = 100_00 - total(values)
  const amount = read(form.amount, 'amount')
  if (amount === undefined) return out
  const rate = form.currency === group.currency ? undefined : read(form.rate, 'rate')
  if (rate !== undefined) {
    const home = convertAmount(amount, rate)
    if (home.ok) out.home = home.value
  }
  if (form.several) out.paidLeft = amount - total(typed(form.paid, 'amount'))
  if (form.split === 'exact') out.left = amount - total(values)
  if (values.some((v) => v.value === undefined)) return out
  const split: Split =
    form.split === 'even'
      ? { kind: 'even', people: active.filter((p) => form.sharers.includes(p.id)) }
      : { kind: form.split, values: values.map((v) => ({ person: v.person, value: v.value ?? 0 })) }
  const shares = splitAmount(amount, split)
  if (!shares.ok) return out
  const home = rate === undefined ? undefined : convertShares(shares.value, rate)
  out.shares = Object.fromEntries(
    shares.value.map((s, i) => [s.person.id, { amount: s.amount, home: home?.ok ? home.value[i].amount : undefined }]),
  )
  return out
}

import { today, type IsoDate } from './domain/dates'
import type { Member } from './domain/ledger'
import { formatNumber, parseNumber, type Cents, type Currency, type NumberError, type NumberKind, type Result } from './domain/money'
import { compareByName, convertAmount, convertShares, splitAmount, splitReceipt, type Rate, type Share, type Split } from './domain/shares'
import { formatDate, parseDate } from './i18n'
import { checkExpense, checkRepeat, type Refusal, type RepeatFields } from './state/actions'
import type { ExpenseFields, Group, Id, Language } from './state/model'

export type SplitKind = 'even' | 'exact' | 'percent' | 'parts'
export type RepeatChoice = 'never' | RepeatFields['every']

/** What each split kind's typed values mean (ADR 0002). */
export const VALUE_KIND: Record<Exclude<SplitKind, 'even'>, NumberKind> = { exact: 'amount', percent: 'percent', parts: 'parts' }

/** One receipt line as typed. `key` stays with the line while others are added or removed. */
export interface LineForm {
  key: string
  name: string
  price: string
  /** Who shares the line evenly. */
  sharers: Id[]
}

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
  /** True: the amount is a receipt's lines + tax + tip; `amount`, `split`, `sharers` and `values` are kept but not used. */
  receipt: boolean
  lines: LineForm[]
  /** Blank means zero. */
  tax: string
  tip: string
  /** How often the expense repeats from its date; `never` is a plain expense. */
  repeat: RepeatChoice
  /** Last date of a repeat, typed; blank means forever. */
  until: string
}

/** An error to show, kept as codes so it follows the language (ADR 0019). */
export type FormError =
  | { kind: 'number'; code: NumberError; number: NumberKind }
  | { kind: 'date'; code: 'empty' | 'invalid-date' }
  | { kind: 'refusal'; refusal: Pick<Refusal, 'error' | 'counts'> }

/**
 * Errors by where they show: `description`, `date`, `amount`, `rate`, `payer` (the one-payer
 * choice), `paid-<person>` and `share-<person>` (a person's input), `payers` and `sharers` (the
 * whole group of inputs), `line-<index>-name`, `line-<index>-price` and `line-<index>-sharers`
 * (a receipt line), `lines`, `tax` and `tip`, `repeat` and `until`, or `form` (anything else).
 */
export type FormErrors = Record<string, FormError>

const refusal = (error: Refusal['error']): FormError => ({ kind: 'refusal', refusal: { error } })
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

let lineCount = 0
/** A blank receipt line shared by `sharers`. */
export const newLine = (sharers: Id[]): LineForm => ({ key: `line-${++lineCount}`, name: '', price: '', sharers })

/** Tax or tip as typed: blank or zero is 0, which `parseNumber` refuses for amounts. */
export function parseExtra(text: string, lang: Language): Result<Cents, NumberError> {
  const parsed = parseNumber(text, 'amount', lang)
  return !parsed.ok && (parsed.error === 'empty' || parsed.error === 'zero') ? { ok: true, value: 0 } : parsed
}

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
    receipt: false,
    lines: [],
    tax: '',
    tip: '',
    repeat: 'never',
    until: '',
  }
}

/** A saved expense as the form shows it, in the current language, with its series' repeat when it is changed with later ones. */
export function formFrom(fields: ExpenseFields, lang: Language, repeat?: RepeatFields): ExpenseForm {
  const { split } = fields
  const values = 'values' in split ? split.values : []
  const extra = (cents: Cents) => (cents ? formatNumber(cents, 'amount', lang) : '')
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
    // A receipt keeps an even split of its line sharers behind it, for switching to one amount.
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
    receipt: split.kind === 'receipt',
    lines:
      split.kind === 'receipt'
        ? split.receipt.lines.map((l) => ({ ...newLine([...l.sharers]), name: l.name, price: formatNumber(l.price, 'amount', lang) }))
        : [],
    tax: split.kind === 'receipt' ? extra(split.receipt.tax) : '',
    tip: split.kind === 'receipt' ? extra(split.receipt.tip) : '',
    repeat: repeat?.every ?? 'never',
    until: repeat?.until ? formatDate(repeat.until, lang) : '',
  }
}

/** Switches how the expense is shared. Typed values mean something else in another kind, so they start over; parts start at 1 each. */
export function withSplit(form: ExpenseForm, split: SplitKind): ExpenseForm {
  const values = split === 'parts' ? Object.fromEntries(form.sharers.map((id) => [id, '1'])) : {}
  return { ...form, split, values }
}

/**
 * Switches between one payer and several; going to several starts with the one payer paying the
 * whole amount, given as typed text (by default the typed amount; a receipt passes its total).
 */
export function withSeveral(form: ExpenseForm, several: boolean, amount = form.amount): ExpenseForm {
  return { ...form, several, paid: several && form.payer ? { [form.payer]: amount } : form.paid }
}

/** Switches between one amount and a receipt. A receipt with no lines starts with one, shared by the even split's sharers. */
export function withReceipt(form: ExpenseForm, receipt: boolean): ExpenseForm {
  return { ...form, receipt, lines: receipt && form.lines.length === 0 ? [newLine(form.sharers)] : form.lines }
}

/**
 * Reads the typed form into `ExpenseFields`, and `RepeatFields` when it repeats, for the action layer,
 * which does the real validation. Only people there on the typed date are read. Returns them, or the typing errors found.
 */
export function readForm(group: Group, form: ExpenseForm, lang: Language): { fields?: ExpenseFields; repeat?: RepeatFields; errors: FormErrors } {
  const errors: FormErrors = {}
  const number = (key: string, text: string, kind: NumberKind): number => {
    const parsed = parseNumber(text, kind, lang)
    if (parsed.ok) return parsed.value
    errors[key] = { kind: 'number', code: parsed.error, number: kind }
    return 0
  }
  const extra = (key: 'tax' | 'tip'): Cents => {
    const parsed = parseExtra(form[key], lang)
    if (parsed.ok) return parsed.value
    errors[key] = { kind: 'number', code: parsed.error, number: 'amount' }
    return 0
  }
  if (!form.description.trim()) errors.description = refusal('missing-description')
  const date = parseDate(form.date, lang)
  if (!date.ok) errors.date = { kind: 'date', code: date.error }
  const { active } = eligible(group, form, lang)
  const typed = (record: Record<Id, string>) => active.filter((p) => record[p.id]?.trim())

  let amount: Cents
  let split: ExpenseFields['split']
  if (form.receipt) {
    const lines = form.lines.map((l, i) => ({
      name: l.name,
      price: number(`line-${i}-price`, l.price, 'amount'),
      sharers: active.filter((p) => l.sharers.includes(p.id)).map((p) => p.id),
    }))
    const receipt = { lines, tax: extra('tax'), tip: extra('tip') }
    amount = sum(lines.map((l) => l.price)) + receipt.tax + receipt.tip
    split = { kind: 'receipt', receipt }
  } else {
    amount = number('amount', form.amount, 'amount')
    const kind = form.split
    split =
      kind === 'even'
        ? { kind, people: active.filter((p) => form.sharers.includes(p.id)).map((p) => p.id) }
        : {
            kind,
            values: typed(form.values).map((p) => ({ person: p.id, value: number(`share-${p.id}`, form.values[p.id], VALUE_KIND[kind]) })),
          }
  }
  const foreign = form.currency !== group.currency
  const rate = foreign ? number('rate', form.rate, 'rate') : undefined

  let payers: ExpenseFields['payers']
  if (form.several) {
    payers = typed(form.paid).map((p) => ({ person: p.id, amount: number(`paid-${p.id}`, form.paid[p.id], 'amount') }))
  } else {
    if (!active.some((p) => p.id === form.payer)) {
      errors.payer = refusal(group.people.some((p) => p.id === form.payer) ? 'person-left' : 'payers-no-people')
    }
    payers = [{ person: form.payer, amount }]
  }

  let repeat: RepeatFields | undefined
  if (form.repeat !== 'never') {
    const until = form.until.trim() ? parseDate(form.until, lang) : undefined
    if (until && !until.ok) errors.until = { kind: 'date', code: until.error }
    repeat = until?.ok ? { every: form.repeat, until: until.value } : { every: form.repeat }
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
  return { fields, ...(repeat && { repeat }), errors }
}

/** Where the action layer's refusal of `fields` shows in the form; `at` points at the person or receipt line (ADR 0007, 0015). */
export function errorKey(r: Pick<Refusal, 'error' | 'at'>, fields: ExpenseFields, group: Group, several: boolean): string {
  const { split } = fields
  const values = 'values' in split ? split.values : []
  const lines = split.kind === 'receipt' ? split.receipt.lines : []
  const sharers = split.kind === 'even' ? split.people : values.map((v) => v.person)
  const line = r.at !== undefined && lines[r.at] ? `line-${r.at}` : undefined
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
    case 'missing-name':
      return line ? `${line}-name` : 'lines'
    case 'invalid-price':
      return line ? `${line}-price` : 'lines'
    case 'no-lines':
      return 'lines'
    case 'invalid-tax':
      return 'tax'
    case 'invalid-tip':
      return 'tip'
    case 'no-people':
    case 'duplicate-person':
      return line ? `${line}-sharers` : 'sharers'
    case 'sum-mismatch':
      return 'sharers'
    case 'invalid-repeat':
      return 'repeat'
    case 'invalid-until':
      return 'until'
    case 'person-left': {
      const id = r.at === undefined ? undefined : group.people[r.at]?.id
      const inLine = id === undefined ? -1 : lines.findIndex((l) => l.sharers.includes(id))
      if (inLine >= 0) return `line-${inLine}-sharers`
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
  const { fields, repeat, errors } = readForm(group, form, lang)
  if (!fields) return errors
  const checked = checkExpense(group, fields)
  if (!checked.ok) return { [errorKey(checked, fields, group, form.several)]: { kind: 'refusal', refusal: checked } }
  const repeated = repeat && checkRepeat(repeat, fields.date)
  return repeated && !repeated.ok ? { [errorKey(repeated, fields, group, form.several)]: { kind: 'refusal', refusal: repeated } } : {}
}

export interface Preview {
  /** A receipt's amount (lines + tax + tip), once every price, the tax and the tip can be read. */
  amount?: Cents
  /** Each sharer's share in the expense currency, and in the home currency when foreign; absent until it can be worked out. */
  shares?: Record<Id, { amount: Cents; home?: Cents }>
  /** The amount in the home currency, when foreign and the rate is valid. */
  home?: Cents
  /** Left to assign, negative when over: cents for exact amounts, hundredths of a percent for percentages. */
  left?: number
  /** Left to assign between several payers, in cents; negative when over. */
  paidLeft?: Cents
}

/** A receipt's amount once prices, tax and tip can be read, and its shares once the slice 1 engine accepts it. */
function previewReceipt(form: ExpenseForm, lang: Language, active: Member[]): { amount?: Cents; shares?: Share[] } {
  const prices = form.lines.map((l) => parseNumber(l.price, 'amount', lang))
  const tax = parseExtra(form.tax, lang)
  const tip = parseExtra(form.tip, lang)
  if (!tax.ok || !tip.ok || prices.some((p) => !p.ok)) return {}
  const lines = form.lines.map((l, i) => {
    const price = prices[i]
    // A blank name does not change the shares, so it must not hide them.
    return { name: '-', price: price.ok ? price.value : 0, sharers: active.filter((p) => l.sharers.includes(p.id)) }
  })
  const split = splitReceipt({ lines, tax: tax.value, tip: tip.value })
  return { amount: sum(lines.map((l) => l.price)) + tax.value + tip.value, shares: split.ok ? split.value.shares : undefined }
}

/** Each share, and in the home currency when there is a rate. */
const sharesOf = (shares: Share[], rate: Rate | undefined): Preview['shares'] => {
  const home = rate === undefined ? undefined : convertShares(shares, rate)
  return Object.fromEntries(shares.map((s, i) => [s.person.id, { amount: s.amount, home: home?.ok ? home.value[i].amount : undefined }]))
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
  const receipt = form.receipt ? previewReceipt(form, lang, active) : undefined
  if (receipt) out.amount = receipt.amount
  const values = receipt || form.split === 'even' ? [] : typed(form.values, VALUE_KIND[form.split])
  if (!receipt && form.split === 'percent') out.left = 100_00 - total(values)
  const amount = receipt ? receipt.amount : read(form.amount, 'amount')
  if (amount === undefined) return out
  const rate = form.currency === group.currency ? undefined : read(form.rate, 'rate')
  if (rate !== undefined) {
    const home = convertAmount(amount, rate)
    if (home.ok) out.home = home.value
  }
  if (form.several) out.paidLeft = amount - total(typed(form.paid, 'amount'))
  if (receipt) {
    if (receipt.shares) out.shares = sharesOf(receipt.shares, rate)
    return out
  }
  if (form.split === 'exact') out.left = amount - total(values)
  if (values.some((v) => v.value === undefined)) return out
  const split: Split =
    form.split === 'even'
      ? { kind: 'even', people: active.filter((p) => form.sharers.includes(p.id)) }
      : { kind: form.split, values: values.map((v) => ({ person: v.person, value: v.value ?? 0 })) }
  const shares = splitAmount(amount, split)
  if (shares.ok) out.shares = sharesOf(shares.value, rate)
  return out
}

import { CURRENCIES, fail, isAmount, ok, type Currency, type Result } from '../domain/money'
import { addDays, isUsableDate, repeatDates, type IsoDate } from '../domain/dates'
import { normalizeName, sameName } from '../domain/names'
import { checkPayers, type SplitError } from '../domain/shares'
import {
  checkExpensePeople,
  checkLeaveDate,
  checkRemovePerson,
  expenseInHome,
  type ExpenseError,
} from '../domain/ledger'
import { equal } from './changes'
import { isGroup } from './validate'
import {
  BUILTIN_CATEGORIES,
  BUILTIN_NAMES,
  LISTS,
  byId,
  copyId,
  ledgerExpenses,
  ledgerPayments,
  personIds,
  toLedgerExpense,
  type BuiltinCategory,
  type Category,
  type Data,
  type ExpenseFields,
  type Group,
  type GroupExpense,
  type Id,
  type ListKey,
  type LogEntry,
  type PaymentFields,
  type Series,
  type SplitData,
} from './model'

/** Which copies of a repeating expense an edit or delete applies to. */
export type Scope = 'this' | 'this-and-later'

export interface RepeatFields {
  every: 'week' | 'month'
  /** Last possible date, inclusive. Absent means forever. */
  until?: IsoDate
}

/** Changes to saved data. `group` is the group id; `id` is the person, category, expense or payment changed. */
export type DataAction =
  | { type: 'create-group'; name: string; currency: Currency }
  | { type: 'rename-group'; group: Id; name: string }
  | { type: 'set-group-currency'; group: Id; currency: Currency }
  | { type: 'delete-group'; group: Id }
  | { type: 'add-person'; group: Id; name: string }
  | { type: 'rename-person'; group: Id; id: Id; name: string }
  | { type: 'set-left'; group: Id; id: Id; date: IsoDate }
  | { type: 'clear-left'; group: Id; id: Id }
  | { type: 'remove-person'; group: Id; id: Id }
  | { type: 'add-category'; group: Id; name: string }
  | { type: 'rename-category'; group: Id; id: Id; name: string }
  | { type: 'delete-category'; group: Id; id: Id }
  /** With `repeat`, creates a series starting on the expense date; its copies due up to today appear at once. */
  | { type: 'add-expense'; group: Id; expense: ExpenseFields; repeat?: RepeatFields }
  /** `scope` is required for a repeat copy. With `this-and-later`, `repeat` defaults to the old series' settings. */
  | { type: 'edit-expense'; group: Id; id: Id; expense: ExpenseFields; scope?: Scope; repeat?: RepeatFields }
  | { type: 'delete-expense'; group: Id; id: Id; scope?: Scope }
  | { type: 'add-payment'; group: Id; payment: PaymentFields }
  | { type: 'edit-payment'; group: Id; id: Id; payment: PaymentFields }
  | { type: 'delete-payment'; group: Id; id: Id }
  /** Replaces every group with `groups` from a full backup, ids kept. Checked like any change (`checkGroups`). */
  | { type: 'replace-all'; groups: Group[] }
  /**
   * Adds one group from a backup with fresh ids. On a name clash: `add` refuses with `duplicate-name`,
   * `replace` deletes the group with that name, `keep-both` names the new one "Name (2)", "Name (3)"…
   */
  | { type: 'import-group'; group: Group; mode: ImportMode }

export type ImportMode = 'add' | 'replace' | 'keep-both'

export type ActionError =
  | 'unknown-group'
  | 'unknown-person'
  | 'unknown-category'
  | 'unknown-expense'
  | 'unknown-payment'
  | 'missing-name'
  | 'duplicate-name'
  | 'invalid-currency'
  | 'currency-locked'
  | 'invalid-date'
  | 'in-later-expense'
  | 'in-expenses'
  | 'in-payments'
  | 'in-series'
  | 'category-locked'
  | 'missing-description'
  | 'person-left'
  | 'missing-scope'
  | 'invalid-repeat'
  | 'invalid-until'
  | 'same-person'
  | 'invalid-backup'
  | ExpenseError
  | `payers-${SplitError}`
  | 'nothing-to-undo'
  | 'nothing-to-redo'
  | 'invalid-setting'
  | 'save-failed'

/** Where a person who cannot be removed still appears. */
export interface Counts {
  expenses: number
  payments: number
  series: number
}

/** A refused change (ADR 0001 shape). `at` follows ADR 0007; `counts` is set only by `remove-person`. */
export interface Refusal {
  ok: false
  error: ActionError
  at?: number
  counts?: Counts
}

export type Outcome<T> = { ok: true; value: T } | Refusal

/** Where groups read from a backup break a rule: `group` is the group's index, `list` and `at` (ADR 0007) the entity in it. */
export interface ContentRefusal extends Refusal {
  group?: number
  list?: ListKey
}

export interface Context {
  today: IsoDate
  newId: () => Id
}

/** The data after the change (repeat copies brought up to date), the id of anything created, and the history entry. */
export interface Applied {
  data: Data
  value?: Id
  log: LogEntry
}

type Params = LogEntry['params']
type GroupChange = { group: Group; value?: Id; params: Params }

const isCurrency = (c: string): c is Currency => (CURRENCIES as readonly string[]).includes(c)
const put = <T extends { id: Id }>(list: T[], item: T): T[] => [...list.filter((x) => x.id !== item.id), item].sort(byId)

function checkName(name: string, others: { id: Id; name: string }[], self?: Id): Result<string, 'missing-name' | 'duplicate-name'> {
  const clean = normalizeName(name)
  if (!clean) return fail('missing-name')
  return others.some((o) => o.id !== self && sameName(o.name, clean)) ? fail('duplicate-name') : ok(clean)
}

/**
 * The starting categories' names in every UI language (data, not UI text). While a category keeps
 * its built-in key the UI may show it under any of them, so no other category may take one.
 */
export const BUILTIN_CATEGORY_NAMES: Record<BuiltinCategory, string[]> = {
  food: ['Food', 'Comida'],
  travel: ['Travel', 'Viajes'],
  housing: ['Housing', 'Vivienda'],
  fun: ['Fun', 'Ocio'],
  other: ['Other', 'Otros'],
}

/** Categories as the names they clash on: a built-in one under each of its names. */
const categoryNames = (categories: Category[]): Category[] =>
  categories.flatMap((c) => (c.builtin ? [c.name, ...BUILTIN_CATEGORY_NAMES[c.builtin]].map((name) => ({ id: c.id, name })) : [c]))

function copySplit(split: SplitData): SplitData {
  if (split.kind === 'even') return { kind: 'even', people: [...split.people] }
  if (split.kind === 'receipt') {
    const { lines, tax, tip } = split.receipt
    return {
      kind: 'receipt',
      receipt: { lines: lines.map((l) => ({ name: l.name.trim(), price: l.price, sharers: [...l.sharers] })), tax, tip },
    }
  }
  return { kind: split.kind, values: split.values.map((v) => ({ person: v.person, value: v.value })) }
}

/**
 * Validates an expense with the slice 1–2 engines and returns the clean fields to store: trimmed
 * text, no rate in the home currency, no payer or exact share of 0. Errors about payers are
 * prefixed `payers-`; `at` is the index in the list given (payers, split values, receipt lines),
 * or in `group.people` for `person-left`.
 */
export function checkExpense(group: Group, input: ExpenseFields, leaveRule = true): Outcome<ExpenseFields> {
  const description = input.description.trim()
  if (!description) return fail('missing-description')
  if (!isUsableDate(input.date)) return fail('invalid-date')
  if (!group.categories.some((c) => c.id === input.category)) return fail('unknown-category')
  if (!isCurrency(input.currency)) return fail('invalid-currency')
  if (!isAmount(input.amount)) return fail('invalid-amount')
  const foreign = input.currency !== group.currency
  if (foreign && input.rate === undefined) return fail('missing-rate')
  const fields: ExpenseFields = {
    description,
    date: input.date,
    category: input.category,
    amount: input.amount,
    currency: input.currency,
    ...(foreign ? { rate: input.rate } : {}),
    payers: input.payers.map((p) => ({ person: p.person, amount: p.amount })),
    split: copySplit(input.split),
  }
  const known = new Set(group.people.map((p) => p.id))
  if (!personIds(fields).every((id) => known.has(id))) return fail('unknown-person')
  const expense = toLedgerExpense(group, fields)
  const payers = checkPayers(fields.amount, expense.payers)
  if (!payers.ok) return fail(`payers-${payers.error}` as const, payers.at)
  const home = expenseInHome(expense, group.currency)
  if (!home.ok) return home
  if (leaveRule) {
    const left = checkExpensePeople(expense, group.people)
    if (!left.ok) return left
  }
  const { split } = fields
  return ok({
    ...fields,
    payers: fields.payers.filter((p) => p.amount > 0),
    split: split.kind === 'exact' ? { kind: 'exact', values: split.values.filter((v) => v.value > 0) } : split,
  })
}

/** Checks repeat settings for a series starting on `start`; the end date may not come before it. */
export function checkRepeat(repeat: RepeatFields, start: IsoDate): Outcome<RepeatFields> {
  if (repeat.every !== 'week' && repeat.every !== 'month') return fail('invalid-repeat')
  if (repeat.until === undefined) return ok({ every: repeat.every })
  if (!isUsableDate(repeat.until) || repeat.until < start) return fail('invalid-until')
  return ok({ every: repeat.every, until: repeat.until })
}

function checkPayment(group: Group, p: PaymentFields): Outcome<PaymentFields> {
  const known = new Set(group.people.map((x) => x.id))
  if (!known.has(p.from) || !known.has(p.to)) return fail('unknown-person')
  if (p.from === p.to) return fail('same-person')
  if (!isAmount(p.amount)) return fail('invalid-amount')
  if (!isUsableDate(p.date)) return fail('invalid-date')
  return ok({ from: p.from, to: p.to, amount: p.amount, date: p.date })
}

const expenseParams = (f: ExpenseFields): Params => ({
  description: f.description,
  amount: f.amount,
  currency: f.currency,
  date: f.date,
})

/** Marks a copy's date so regeneration never re-creates it. */
const skip = (group: Group, series: Series, date: IsoDate): Group => ({
  ...group,
  series: put(group.series, { ...series, skipped: [...series.skipped, date].sort() }),
})

/** The occurrence date of a copy of `series` edited alone (a plain expense with id `<series>:<date>`), else undefined. */
function detachedDate(e: GroupExpense, series: Series): IsoDate | undefined {
  const prefix = `${series.id}:`
  return e.series === undefined && e.id.startsWith(prefix) ? e.id.slice(prefix.length) : undefined
}

/**
 * Ends a series the day before `date` and deletes its copies from `date` on; drops it if nothing is
 * left. With `detached`, copies edited alone from `date` on are deleted too (delete "this and later").
 */
function endSeries(group: Group, series: Series, date: IsoDate, detached = false): Group {
  const until = addDays(date, -1)
  const rest = group.series.filter((s) => s.id !== series.id)
  const later = (e: GroupExpense) => {
    const d = e.series === series.id ? e.date : detached ? detachedDate(e, series) : undefined
    return d !== undefined && d >= date
  }
  return {
    ...group,
    expenses: group.expenses.filter((e) => !later(e)),
    series: until < series.template.date ? rest : put(rest, { ...series, until }),
  }
}

/**
 * Dates from `date` on that a series continuing `series` must not re-create: its skipped dates and
 * the dates of copies edited alone, which stay as they are.
 */
function carriedSkips(group: Group, series: Series, date: IsoDate): IsoDate[] {
  const detached = group.expenses.map((e) => detachedDate(e, series)).filter((d) => d !== undefined)
  return [...new Set([...series.skipped, ...detached])].filter((d) => d >= date).sort()
}

/** Applies one change after validating it, then brings repeat copies up to `ctx.today`. Never throws for bad input. */
export function applyAction(data: Data, action: DataAction, ctx: Context): Outcome<Applied> {
  const result = change(data, action, ctx)
  if (!result.ok) return result
  return ok({ ...result.value, data: regenerate(result.value.data, ctx.today) })
}

function change(data: Data, action: DataAction, ctx: Context): Outcome<Applied> {
  if (action.type === 'create-group') {
    const name = checkName(action.name, data.groups)
    if (!name.ok) return name
    if (!isCurrency(action.currency)) return fail('invalid-currency')
    const id = ctx.newId()
    const group: Group = {
      id,
      name: name.value,
      currency: action.currency,
      people: [],
      categories: BUILTIN_CATEGORIES.map((builtin) => ({ id: ctx.newId(), name: BUILTIN_NAMES[builtin], builtin })),
      expenses: [],
      series: [],
      payments: [],
    }
    return ok({
      data: { groups: put(data.groups, group) },
      value: id,
      log: { code: action.type, params: { name: group.name, currency: group.currency } },
    })
  }
  if (action.type === 'replace-all') {
    const groups = checkGroups(action.groups)
    if (!groups.ok) return groups
    return ok({ data: { groups: [...groups.value].sort(byId) }, log: { code: action.type, params: { groups: groups.value.length } } })
  }
  if (action.type === 'import-group') return importGroup(data, action, ctx)
  const group = data.groups.find((g) => g.id === action.group)
  if (!group) return fail('unknown-group')
  if (action.type === 'delete-group') {
    return ok({ data: { groups: data.groups.filter((g) => g !== group) }, log: { code: action.type, params: { name: group.name } } })
  }
  const result = changeGroup(data, group, action, ctx)
  if (!result.ok) return result
  const { group: next, value, params } = result.value
  return ok({
    data: { groups: put(data.groups, next) },
    value,
    log: { code: action.type, params: { group: group.name, ...params } },
  })
}

/**
 * Checks groups read from a backup by the rules every change follows: structure (`isGroup`), unique
 * group ids and names, unique people and category names, and every expense, repeat and payment
 * through `checkExpense`, `checkRepeat` and `checkPayment`. A structural problem is `invalid-backup`.
 * Returns the groups rebuilt from their checked values only, as an action would store them: names
 * normalised, no payer or exact share of 0, no rate in the home currency, no unknown properties.
 */
export function checkGroups(values: unknown): { ok: true; value: Group[] } | ContentRefusal {
  if (!Array.isArray(values)) return fail('invalid-backup')
  const groups: Group[] = []
  for (const [i, value] of values.entries()) {
    const result = checkGroup(value)
    if (!result.ok) return { ...result, group: i }
    if (groups.some((g) => g.id === result.value.id)) return { ok: false, error: 'invalid-backup', group: i }
    if (groups.some((g) => sameName(g.name, result.value.name))) return { ok: false, error: 'duplicate-name', group: i }
    groups.push(result.value)
  }
  return ok(groups)
}

function checkGroup(value: unknown): { ok: true; value: Group } | ContentRefusal {
  if (!isGroup(value)) return fail('invalid-backup')
  const refuse = (r: Refusal, list: ListKey, at: number): ContentRefusal => ({ ok: false, error: r.error, list, at })
  // Built up list by list, so each check runs against what is already clean.
  const g: Group = { id: value.id, name: normalizeName(value.name), currency: value.currency, people: [], categories: [], expenses: [], series: [], payments: [] }
  for (const [i, p] of value.people.entries()) {
    const name = checkName(p.name, g.people)
    if (!name.ok) return refuse(name, 'people', i)
    if (p.left !== undefined && !isUsableDate(p.left)) return refuse(fail('invalid-date'), 'people', i)
    g.people.push({ id: p.id, name: name.value, ...(p.left !== undefined && { left: p.left }) })
  }
  for (const [i, c] of value.categories.entries()) {
    const name = checkName(c.name, categoryNames(g.categories))
    if (!name.ok) return refuse(name, 'categories', i)
    g.categories.push({ id: c.id, name: name.value, ...(c.builtin && { builtin: c.builtin }) })
  }
  for (const [i, e] of value.expenses.entries()) {
    const fields = checkExpense(g, e)
    if (!fields.ok) return refuse(fields, 'expenses', i)
    g.expenses.push({ ...fields.value, id: e.id, ...(e.series !== undefined && { series: e.series }) })
  }
  for (const [i, s] of value.series.entries()) {
    // As in `regenerate`: the leave rule applies to each copy's own date, not to the template's.
    const fields = checkExpense(g, s.template, false)
    if (!fields.ok) return refuse(fields, 'series', i)
    const repeat = checkRepeat(s, s.template.date)
    if (!repeat.ok) return refuse(repeat, 'series', i)
    g.series.push({ id: s.id, template: fields.value, ...repeat.value, skipped: [...s.skipped] })
  }
  for (const [i, p] of value.payments.entries()) {
    const fields = checkPayment(g, p)
    if (!fields.ok) return refuse(fields, 'payments', i)
    g.payments.push({ ...fields.value, id: p.id })
  }
  for (const key of LISTS) (g[key] as { id: Id }[]).sort(byId)
  return ok(g)
}

/** `name`, or the first of "name (2)", "name (3)"… that no group in `groups` has. */
function freeName(name: string, groups: Group[]): string {
  let free = name
  for (let n = 2; groups.some((g) => sameName(g.name, free)); n++) free = `${name} (${n})`
  return free
}

/**
 * The group with every id replaced by a fresh one, handed out in the old ids' order so each list keeps
 * its creation order (and the alphabetical tie rule its ties). A repeat copy `<series>:<date>` follows its series.
 */
function withNewIds(group: Group, newId: () => Id): Group {
  const fresh = new Map<Id, Id>()
  const old = LISTS.flatMap((key) => (group[key] as { id: Id }[]).map((e) => e.id))
  for (const id of [...new Set(old.filter((id) => !id.includes(':')))].sort()) fresh.set(id, newId())
  const to = (id: Id): Id => {
    const i = id.indexOf(':')
    const head = i < 0 ? id : id.slice(0, i)
    return (fresh.get(head) ?? head) + (i < 0 ? '' : id.slice(i))
  }
  const fields = <T extends ExpenseFields>(f: T): T => {
    const { split } = f
    const people = (ids: Id[]) => ids.map(to)
    return {
      ...f,
      category: to(f.category),
      payers: f.payers.map((p) => ({ ...p, person: to(p.person) })),
      split:
        split.kind === 'even'
          ? { kind: 'even', people: people(split.people) }
          : split.kind === 'receipt'
            ? { kind: 'receipt', receipt: { ...split.receipt, lines: split.receipt.lines.map((l) => ({ ...l, sharers: people(l.sharers) })) } }
            : { kind: split.kind, values: split.values.map((v) => ({ ...v, person: to(v.person) })) },
    }
  }
  return {
    ...group,
    id: newId(),
    people: group.people.map((p) => ({ ...p, id: to(p.id) })).sort(byId),
    categories: group.categories.map((c) => ({ ...c, id: to(c.id) })).sort(byId),
    expenses: group.expenses
      .map((e) => ({ ...fields(e), id: to(e.id), ...(e.series !== undefined && { series: to(e.series) }) }))
      .sort(byId),
    series: group.series.map((s) => ({ ...s, id: to(s.id), template: fields(s.template) })).sort(byId),
    payments: group.payments.map((p) => ({ ...p, id: to(p.id), from: to(p.from), to: to(p.to) })).sort(byId),
  }
}

function importGroup(data: Data, action: Extract<DataAction, { type: 'import-group' }>, ctx: Context): Outcome<Applied> {
  const checked = checkGroups([action.group])
  if (!checked.ok) return checked
  const name = normalizeName(checked.value[0].name)
  const clash = data.groups.find((g) => sameName(g.name, name))
  if (clash && action.mode === 'add') return fail('duplicate-name')
  const rest = action.mode === 'replace' ? data.groups.filter((g) => g !== clash) : data.groups
  const group = { ...withNewIds(checked.value[0], ctx.newId), name: freeName(name, rest) }
  const mode: ImportMode = clash ? action.mode : 'add'
  return ok({ data: { groups: put(rest, group) }, value: group.id, log: { code: action.type, params: { name: group.name, mode } } })
}

function changeGroup(data: Data, group: Group, action: DataAction, ctx: Context): Outcome<GroupChange> {
  switch (action.type) {
    case 'rename-group': {
      const name = checkName(action.name, data.groups, group.id)
      if (!name.ok) return name
      return ok({ group: { ...group, name: name.value }, params: { from: group.name, to: name.value } })
    }
    case 'set-group-currency': {
      if (!isCurrency(action.currency)) return fail('invalid-currency')
      if (group.expenses.length || group.payments.length || group.series.length) return fail('currency-locked')
      return ok({ group: { ...group, currency: action.currency }, params: { from: group.currency, to: action.currency } })
    }
    case 'add-person': {
      const name = checkName(action.name, group.people)
      if (!name.ok) return name
      const id = ctx.newId()
      return ok({ group: { ...group, people: put(group.people, { id, name: name.value }) }, value: id, params: { name: name.value } })
    }
    case 'rename-person':
    case 'set-left':
    case 'clear-left':
    case 'remove-person':
      return changePerson(group, action)
    case 'add-category': {
      const name = checkName(action.name, categoryNames(group.categories))
      if (!name.ok) return name
      const id = ctx.newId()
      return ok({
        group: { ...group, categories: put(group.categories, { id, name: name.value }) },
        value: id,
        params: { name: name.value },
      })
    }
    case 'rename-category':
    case 'delete-category':
      return changeCategory(group, action)
    case 'add-expense': {
      const fields = checkExpense(group, action.expense)
      if (!fields.ok) return fields
      const params = expenseParams(fields.value)
      const id = ctx.newId()
      if (!action.repeat) {
        return ok({ group: { ...group, expenses: put(group.expenses, { ...fields.value, id }) }, value: id, params })
      }
      const repeat = checkRepeat(action.repeat, fields.value.date)
      if (!repeat.ok) return repeat
      const series: Series = { id, template: fields.value, ...repeat.value, skipped: [] }
      return ok({ group: { ...group, series: put(group.series, series) }, value: id, params: { ...params, every: repeat.value.every } })
    }
    case 'edit-expense':
    case 'delete-expense':
      return changeExpense(group, action, ctx)
    case 'add-payment':
    case 'edit-payment': {
      const old = action.type === 'edit-payment' ? group.payments.find((p) => p.id === action.id) : undefined
      if (action.type === 'edit-payment' && !old) return fail('unknown-payment')
      const fields = checkPayment(group, action.payment)
      if (!fields.ok) return fields
      const id = old?.id ?? ctx.newId()
      return ok({
        group: { ...group, payments: put(group.payments, { ...fields.value, id }) },
        value: old ? undefined : id,
        params: paymentParams(group, fields.value),
      })
    }
    case 'delete-payment': {
      const old = group.payments.find((p) => p.id === action.id)
      if (!old) return fail('unknown-payment')
      return ok({ group: { ...group, payments: group.payments.filter((p) => p !== old) }, params: paymentParams(group, old) })
    }
    default:
      return fail('unknown-group')
  }
}

function paymentParams(group: Group, p: PaymentFields): Params {
  const name = (id: Id) => group.people.find((x) => x.id === id)?.name ?? ''
  return { from: name(p.from), to: name(p.to), amount: p.amount, currency: group.currency, date: p.date }
}

type PersonAction = Extract<DataAction, { type: 'rename-person' | 'set-left' | 'clear-left' | 'remove-person' }>

function changePerson(group: Group, action: PersonAction): Outcome<GroupChange> {
  const person = group.people.find((p) => p.id === action.id)
  if (!person) return fail('unknown-person')
  const params = { name: person.name }
  switch (action.type) {
    case 'rename-person': {
      const name = checkName(action.name, group.people, person.id)
      if (!name.ok) return name
      return ok({ group: { ...group, people: put(group.people, { ...person, name: name.value }) }, params: { from: person.name, to: name.value } })
    }
    case 'set-left': {
      if (!isUsableDate(action.date)) return fail('invalid-date')
      const allowed = checkLeaveDate(person, action.date, ledgerExpenses(group))
      if (!allowed.ok) return allowed
      return ok({ group: { ...group, people: put(group.people, { ...person, left: action.date }) }, params: { ...params, date: action.date } })
    }
    case 'clear-left': {
      const rest = { ...person }
      delete rest.left
      return ok({ group: { ...group, people: put(group.people, rest) }, params })
    }
    case 'remove-person': {
      const check = checkRemovePerson(person, ledgerExpenses(group), ledgerPayments(group))
      const series = group.series.filter((s) => personIds(s.template).includes(person.id)).length
      if (!check.ok) return { ok: false, error: check.error, counts: { expenses: check.expenses, payments: check.payments, series } }
      if (series) return { ok: false, error: 'in-series', counts: { expenses: 0, payments: 0, series } }
      return ok({ group: { ...group, people: group.people.filter((p) => p !== person) }, params })
    }
  }
}

type CategoryAction = Extract<DataAction, { type: 'rename-category' | 'delete-category' }>

function changeCategory(group: Group, action: CategoryAction): Outcome<GroupChange> {
  const category = group.categories.find((c) => c.id === action.id)
  if (!category) return fail('unknown-category')
  const other = group.categories.find((c) => c.builtin === 'other')
  if (category.builtin === 'other' || !other) return fail('category-locked')
  const key: Params = category.builtin ? { key: category.builtin } : {}
  if (action.type === 'rename-category') {
    const name = checkName(action.name, categoryNames(group.categories), category.id)
    if (!name.ok) return name
    return ok({
      group: { ...group, categories: put(group.categories, { id: category.id, name: name.value }) },
      params: { from: category.name, ...key, to: name.value },
    })
  }
  const move = <T extends ExpenseFields>(e: T): T => (e.category === category.id ? { ...e, category: other.id } : e)
  return ok({
    group: {
      ...group,
      categories: group.categories.filter((c) => c !== category),
      expenses: group.expenses.map(move),
      series: group.series.map((s) => (s.template.category === category.id ? { ...s, template: move(s.template) } : s)),
    },
    params: { name: category.name, ...key },
  })
}

type ExpenseAction = Extract<DataAction, { type: 'edit-expense' | 'delete-expense' }>

function changeExpense(group: Group, action: ExpenseAction, ctx: Context): Outcome<GroupChange> {
  const old = group.expenses.find((e) => e.id === action.id)
  if (!old) return fail('unknown-expense')
  const series = old.series === undefined ? undefined : group.series.find((s) => s.id === old.series)
  if (series && !action.scope) return fail('missing-scope')
  const scope: Params = series && action.scope ? { scope: action.scope } : {}
  if (action.type === 'delete-expense') {
    const params = { ...expenseParams(old), ...scope }
    if (series && action.scope === 'this-and-later') return ok({ group: endSeries(group, series, old.date, true), params })
    const g = series ? skip(group, series, old.date) : group
    return ok({ group: { ...g, expenses: g.expenses.filter((e) => e.id !== old.id) }, params })
  }
  const fields = checkExpense(group, action.expense)
  if (!fields.ok) return fields
  const params = { ...expenseParams(fields.value), ...scope }
  if (!series || action.scope === 'this') {
    // Detached: a plain expense now, and its date is skipped so the series never re-creates it.
    const g = series ? skip(group, series, old.date) : group
    return ok({ group: { ...g, expenses: put(g.expenses, { ...fields.value, id: old.id }) }, params })
  }
  const repeat = checkRepeat(action.repeat ?? { every: series.every, until: series.until }, fields.value.date)
  if (!repeat.ok) return repeat
  const ended = endSeries(group, series, old.date)
  const id = ctx.newId()
  const skipped = carriedSkips(group, series, old.date)
  return ok({
    group: { ...ended, series: put(ended.series, { id, template: fields.value, ...repeat.value, skipped }) },
    value: id,
    params,
  })
}

/**
 * Brings repeat copies in line with their series as of `today`. Untouched copies are derived data:
 * each series gets exactly one copy per due, non-skipped date whose people had not left, built from
 * its template with the id `<series>:<date>`; any other copy (orphaned by undo, past `until`) is
 * removed. Idempotent, and returns `data` itself when nothing changes, so undo and redo can apply
 * their saved changes and call this afterwards without fighting it.
 */
export function regenerate(data: Data, today: IsoDate): Data {
  let changed = false
  const groups = data.groups.map((g) => {
    const next = regenerateGroup(g, today)
    if (next !== g) changed = true
    return next
  })
  return changed ? { groups } : data
}

function regenerateGroup(group: Group, today: IsoDate): Group {
  if (group.series.length === 0 && !group.expenses.some((e) => e.series !== undefined)) return group
  const plain = new Set(group.expenses.filter((e) => e.series === undefined).map((e) => e.id))
  const wanted = new Map<Id, GroupExpense>()
  for (const s of group.series) {
    if (!checkExpense(group, s.template, false).ok) continue
    const expense = toLedgerExpense(group, s.template)
    const skipped = new Set(s.skipped)
    for (const date of repeatDates({ every: s.every, start: s.template.date, until: s.until }, today)) {
      const id = copyId(s.id, date)
      if (skipped.has(date) || plain.has(id)) continue
      if (!checkExpensePeople({ ...expense, date }, group.people).ok) continue
      wanted.set(id, { ...s.template, date, id, series: s.id })
    }
  }
  let changed = false
  const expenses: GroupExpense[] = []
  for (const e of group.expenses) {
    if (e.series === undefined) {
      expenses.push(e)
      continue
    }
    const want = wanted.get(e.id)
    wanted.delete(e.id)
    if (want && equal(e, want)) expenses.push(e)
    else {
      changed = true
      if (want) expenses.push(want)
    }
  }
  if (wanted.size > 0) changed = true
  return changed ? { ...group, expenses: [...expenses, ...wanted.values()].sort(byId) } : group
}

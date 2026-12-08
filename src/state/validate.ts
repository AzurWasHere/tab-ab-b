import { CURRENCIES } from '../domain/money'
import { isValidDate } from '../domain/dates'
import { normalizeName } from '../domain/names'
import {
  BUILTIN_CATEGORIES,
  LANGUAGES,
  LISTS,
  THEMES,
  personIds,
  type ExpenseFields,
  type Group,
  type ListKey,
  type Saved,
  type Settings,
} from './model'

// Structural checks for text read back from storage: types, dates, currencies, unique ids and
// references inside each group. Money rules are not re-run; the action layer enforced them on write.

type Obj = Record<string, unknown>
type Check = (v: unknown) => boolean

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const isName: Check = (v) => isText(v) && normalizeName(v) !== ''
const isId: Check = (v) => isText(v) && v !== ''
const isInt: Check = (v) => Number.isSafeInteger(v)
const isDate: Check = (v) => isText(v) && isValidDate(v)
const oneOf = (values: readonly unknown[]): Check => (v) => values.includes(v)
const optional = (check: Check): Check => (v) => v === undefined || check(v)
const listOf = (v: unknown, check: Check): v is unknown[] => Array.isArray(v) && v.every(check)
const uniqueIds = (list: unknown[]): boolean => new Set(list.map((x) => (x as { id: string }).id)).size === list.length
const isCurrency = oneOf(CURRENCIES)

const isMember: Check = (v) => isObj(v) && isId(v.id) && isName(v.name) && optional(isDate)(v.left)
const isCategory: Check = (v) =>
  isObj(v) && isId(v.id) && isName(v.name) && optional(oneOf(BUILTIN_CATEGORIES))(v.builtin)
const isPayer: Check = (v) => isObj(v) && isId(v.person) && isInt(v.amount)
const isValue: Check = (v) => isObj(v) && isId(v.person) && isInt(v.value)
const isLine: Check = (v) => isObj(v) && isText(v.name) && isInt(v.price) && listOf(v.sharers, isId)

function isSplit(v: unknown): boolean {
  if (!isObj(v)) return false
  if (v.kind === 'even') return listOf(v.people, isId)
  if (v.kind === 'exact' || v.kind === 'percent' || v.kind === 'parts') return listOf(v.values, isValue)
  const r = v.receipt
  return v.kind === 'receipt' && isObj(r) && listOf(r.lines, isLine) && isInt(r.tax) && isInt(r.tip)
}

const isFields: Check = (v) =>
  isObj(v) &&
  isText(v.description) &&
  isDate(v.date) &&
  isId(v.category) &&
  isInt(v.amount) &&
  isCurrency(v.currency) &&
  optional(isInt)(v.rate) &&
  listOf(v.payers, isPayer) &&
  isSplit(v.split)
const isExpense: Check = (v) => isObj(v) && isFields(v) && isId(v.id) && optional(isId)(v.series)
const isSeries: Check = (v) =>
  isObj(v) &&
  isId(v.id) &&
  isFields(v.template) &&
  oneOf(['week', 'month'])(v.every) &&
  optional(isDate)(v.until) &&
  listOf(v.skipped, isDate)
const isPayment: Check = (v) => isObj(v) && isId(v.id) && isId(v.from) && isId(v.to) && isInt(v.amount) && isDate(v.date)
const isHead: Check = (v) => isObj(v) && isName(v.name) && isCurrency(v.currency)

const ENTITY: Record<ListKey, Check> = {
  people: isMember,
  categories: isCategory,
  expenses: isExpense,
  series: isSeries,
  payments: isPayment,
}

/** Whether a value is a structurally valid group: types, unique ids, and references inside it. */
export function isGroup(v: unknown): v is Group {
  if (!isObj(v) || !isId(v.id) || !isHead(v)) return false
  if (!LISTS.every((key) => listOf(v[key], ENTITY[key]) && uniqueIds(v[key]))) return false
  const g = v as unknown as Group
  const people = new Set(g.people.map((p) => p.id))
  const categories = new Set(g.categories.map((c) => c.id))
  const refsOk = (f: ExpenseFields) => categories.has(f.category) && personIds(f).every((id) => people.has(id))
  return (
    g.categories.filter((c) => c.builtin === 'other').length === 1 &&
    g.expenses.every(refsOk) &&
    g.series.every((s) => refsOk(s.template)) &&
    g.payments.every((p) => people.has(p.from) && people.has(p.to))
  )
}

const isParams: Check = (v) => isObj(v) && Object.values(v).every((x) => isText(x) || Number.isFinite(x))
const orNull = (check: Check): Check => (v) => v === null || check(v)

function isChange(v: unknown): boolean {
  if (!isObj(v) || !isId(v.group)) return false
  if (v.key === 'group') return orNull(isGroup)(v.before) && orNull(isGroup)(v.after)
  if (v.key === 'head') return isHead(v.before) && isHead(v.after)
  if (!LISTS.includes(v.key as ListKey) || !isId(v.id)) return false
  const entity = (x: unknown) => x === null || (ENTITY[v.key as ListKey](x) && (x as Obj).id === v.id)
  return entity(v.before) && entity(v.after)
}

const isStep: Check = (v) => isObj(v) && isText(v.code) && isParams(v.params) && listOf(v.changes, isChange)
const isEntry: Check = (v) => isObj(v) && isInt(v.time) && isText(v.code) && isParams(v.params)

/** Whether parsed JSON is a valid saved state of schema version 1. */
export function isSaved(v: unknown): v is Saved {
  return (
    isObj(v) &&
    v.version === 1 &&
    isObj(v.data) &&
    listOf(v.data.groups, isGroup) &&
    uniqueIds(v.data.groups) &&
    listOf(v.undo, isStep) &&
    listOf(v.redo, isStep) &&
    listOf(v.history, isEntry)
  )
}

/** Settings from parsed JSON; any missing or invalid field takes its default. */
export function toSettings(v: unknown, defaults: Settings): Settings {
  const o = isObj(v) ? v : {}
  return {
    language: oneOf(LANGUAGES)(o.language) ? (o.language as Settings['language']) : defaults.language,
    theme: oneOf(THEMES)(o.theme) ? (o.theme as Settings['theme']) : defaults.theme,
    group: o.group === null || isId(o.group) ? (o.group as Settings['group']) : defaults.group,
  }
}

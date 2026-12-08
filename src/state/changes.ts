import { LISTS, byId, type Change, type Data, type Group, type GroupHead, type Id } from './model'

type Entity = { id: Id }

/** Deep equality for JSON-like values; a key holding `undefined` counts as absent, as after a save. */
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>
  const y = b as Record<string, unknown>
  const keys = (o: Record<string, unknown>) => Object.keys(o).filter((k) => o[k] !== undefined)
  const kx = keys(x)
  return kx.length === keys(y).length && kx.every((k) => equal(x[k], y[k]))
}

const head = (g: Group): GroupHead => ({ name: g.name, currency: g.currency })

/**
 * The entity-level changes from `a` to `b`. Unchanged entities are skipped by reference first,
 * so the cost follows the size of the change, not of the data.
 */
export function diff(a: Data, b: Data): Change[] {
  const changes: Change[] = []
  const before = new Map(a.groups.map((g) => [g.id, g]))
  const after = new Map(b.groups.map((g) => [g.id, g]))
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const x = before.get(id)
    const y = after.get(id)
    if (x === y) continue
    if (!x || !y) {
      changes.push({ group: id, key: 'group', before: x ?? null, after: y ?? null })
      continue
    }
    if (!equal(head(x), head(y))) changes.push({ group: id, key: 'head', before: head(x), after: head(y) })
    for (const key of LISTS) {
      const xs = x[key] as Entity[]
      const ys = y[key] as Entity[]
      if (xs === ys) continue
      const old = new Map(xs.map((e) => [e.id, e]))
      const now = new Map(ys.map((e) => [e.id, e]))
      for (const eid of new Set([...old.keys(), ...now.keys()])) {
        const p = old.get(eid) ?? null
        const q = now.get(eid) ?? null
        if (!equal(p, q)) changes.push({ group: id, key, id: eid, before: p, after: q })
      }
    }
  }
  return changes
}

/** Sets every changed entity to its `before` (undo) or `after` (redo) value. Lists stay sorted by id. */
export function applyChanges(data: Data, changes: Change[], side: 'before' | 'after'): Data {
  const groups = new Map(data.groups.map((g) => [g.id, g]))
  for (const c of changes) {
    if (c.key === 'group') {
      const value = c[side]
      if (value) groups.set(c.group, value)
      else groups.delete(c.group)
      continue
    }
    const group = groups.get(c.group)
    if (!group) continue
    if (c.key === 'head') {
      groups.set(c.group, { ...group, ...c[side] })
      continue
    }
    const value = c[side]
    const list = (group[c.key] as Entity[]).filter((e) => e.id !== c.id)
    if (value) list.push(value)
    groups.set(c.group, { ...group, [c.key]: list.sort(byId) } as Group)
  }
  return { groups: [...groups.values()].sort(byId) }
}

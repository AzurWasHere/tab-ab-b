import type { IsoDate } from '../domain/dates'
import { checkGroups, type ActionError } from './actions'
import type { Group, ListKey } from './model'

// Backup files: an app marker, a format version, the export time and the data (groups only:
// never undo, redo, history or settings). Reading one checks it by the action layer's rules.

export const BACKUP_APP = 'tab'
export const BACKUP_VERSION = 1
/** Larger files are refused before they are read: no real backup comes near this. */
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024

/** `all` replaces everything when loaded; `group` holds exactly one group, added beside the others. */
export type BackupKind = 'all' | 'group'

export type BackupError = 'too-large' | 'unreadable' | 'not-json' | 'not-backup' | 'newer-version' | 'invalid-content'

/** Why a file was refused: for `invalid-content`, the action layer's `reason` and, when known, where (names as in the file). */
export interface BackupProblem {
  ok: false
  error: BackupError
  reason?: ActionError
  group?: string
  list?: ListKey
  item?: string
}

export type BackupRead = { ok: true; kind: BackupKind; groups: Group[] } | BackupProblem

/** The backup file's text. */
export const backupText = (groups: Group[], kind: BackupKind, now: Date): string =>
  JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, exported: now.toISOString(), kind, data: { groups } }, null, 2)

/** `tab-backup-2026-12-08.json` for everything, `tab-<group name>-2026-12-08.<ext>` for one group (name reduced to a-z, 0-9 and `-`). */
export function fileName(group: string | undefined, day: IsoDate, ext: 'json' | 'csv'): string {
  const slug = group
    ?.normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '')
  return `tab-${group === undefined ? 'backup' : slug || 'group'}-${day}.${ext}`
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Reads a backup file's text. Never throws; a refused file comes back as a problem and changes nothing. */
export function readBackup(text: string): BackupRead {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { ok: false, error: 'not-json' }
  }
  if (!isObj(value) || value.app !== BACKUP_APP || typeof value.version !== 'number') return { ok: false, error: 'not-backup' }
  if (value.version > BACKUP_VERSION) return { ok: false, error: 'newer-version' }
  const { kind, data } = value
  const groups = isObj(data) ? data.groups : undefined
  if (value.version !== BACKUP_VERSION || (kind !== 'all' && kind !== 'group') || !Array.isArray(groups) || (kind === 'group' && groups.length !== 1)) {
    return { ok: false, error: 'invalid-content' }
  }
  const checked = checkGroups(groups)
  if (checked.ok) return { ok: true, kind, groups: checked.value }
  const problem: BackupProblem = { ok: false, error: 'invalid-content', reason: checked.error }
  const group: unknown = checked.group === undefined ? undefined : groups[checked.group]
  if (isObj(group) && typeof group.name === 'string') problem.group = group.name
  const { list, at } = checked
  if (list === undefined || at === undefined) return problem
  // `list` is set only once the group passed the structural check, so the entity has its fields.
  const entity = (group as unknown as Group)[list][at]
  problem.list = list
  problem.item =
    list === 'payments'
      ? String(at + 1)
      : list === 'series'
        ? (entity as Group['series'][number]).template.description
        : list === 'expenses'
          ? (entity as Group['expenses'][number]).description
          : (entity as { name: string }).name
  return problem
}

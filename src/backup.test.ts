import { describe, expect, it } from 'vitest'
import { backupFileName, MAX_BACKUP_BYTES, readBackup } from './backup.ts'
import type { TabState } from './tab/index.ts'

const state: TabState = {
  version: 1,
  people: [{ id: 'a', name: 'Ann' }],
  expenses: [{ id: 'e', description: 'Taxi', amountCents: 1250, paidBy: 'a', sharedWith: ['a'] }],
}

describe('backupFileName', () => {
  it('uses the local date with padded month and day', () => {
    expect(backupFileName(new Date(2026, 0, 5, 23, 59))).toBe('tab-backup-2026-01-05.json')
    expect(backupFileName(new Date(2026, 11, 31, 0, 1))).toBe('tab-backup-2026-12-31.json')
  })
})

describe('readBackup', () => {
  it('reads a saved backup back', async () => {
    expect(await readBackup(new Blob([JSON.stringify(state, null, 2)]))).toEqual({ ok: true, value: state })
  })

  it('rejects files over 1 MB without reading them', async () => {
    const big = new Blob(['x'.repeat(MAX_BACKUP_BYTES + 1)])
    const result = await readBackup(big)
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toContain('larger than 1 MB')
  })

  it('reports a file the browser cannot read', async () => {
    const broken = { size: 10, text: () => Promise.reject(new Error('NotReadableError')) } as unknown as Blob
    expect(await readBackup(broken)).toEqual({ ok: false, error: 'The browser could not read it.' })
  })

  it('passes non-JSON and wrong-shape files through parseTabText', async () => {
    const notJson = await readBackup(new Blob(['hello']))
    expect(!notJson.ok && notJson.error).toContain('not valid JSON')
    const wrongShape = await readBackup(new Blob(['{"version":1,"people":[]}']))
    expect(!wrongShape.ok && wrongShape.error).toContain('no list of expenses')
  })
})

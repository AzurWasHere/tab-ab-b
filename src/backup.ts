import { parseTabText, type Result, type TabState } from './tab/index.ts'

export const MAX_BACKUP_BYTES = 1024 * 1024

/** `tab-backup-YYYY-MM-DD.json` for the given day in local time. */
export function backupFileName(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `tab-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

/** Starts a download of the whole state as a JSON file. Returns the file name. */
export function downloadBackup(state: TabState, now = new Date()): string {
  const name = backupFileName(now)
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Revoke late: iOS Safari starts blob downloads asynchronously and fails if the URL is gone (FileSaver.js waits ~40 s).
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return name
}

/** Reads a chosen backup file into a valid state, or a plain-words reason it can't be used. Never throws. */
export async function readBackup(file: Blob): Promise<Result<TabState>> {
  if (file.size > MAX_BACKUP_BYTES) return { ok: false, error: 'It is larger than 1 MB, so it is not a Tab backup.' }
  let text: string
  try {
    text = await file.text()
  } catch {
    return { ok: false, error: 'The browser could not read it.' }
  }
  return parseTabText(text)
}

import { useState, type ChangeEvent } from 'react'
import { useAct, useAnnounce } from './act'
import { Dialog } from './components/Dialog'
import { Field } from './components/Field'
import { expensesCsv } from './csv'
import { today } from './domain/dates'
import { describe, errorText, useT, type Messages } from './i18n'
import type { ImportMode } from './state/actions'
import { MAX_BACKUP_BYTES, backupText, fileName, readBackup, type BackupKind, type BackupProblem, type BackupRead } from './state/backup'
import type { Group } from './state/model'
import { appStore, useAppState, type DispatchResult } from './state/store'

/** Hands `text` to the browser as a file download. */
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url))
}

/** A refused file in words, naming the group and the entity when the problem is known. */
function problemText(t: Messages, p: BackupProblem): string {
  if (!p.reason) return t.backupErrors[p.error]
  const where = [p.group !== undefined && t.inGroup(p.group), p.list && p.item !== undefined && t.backupItem[p.list](p.item)]
  const place = where.filter(Boolean).join(', ')
  const reason = errorText(t, { error: p.reason })
  return place ? t.backupProblem(place, reason) : `${t.backupErrors[p.error]} ${reason}`
}

/**
 * Whole-app backup and restore, beside the groups list. A full backup asks before replacing everything;
 * a one-group backup is added, and on a name clash asks to replace it, keep both or cancel. Each load is
 * one undoable change. A refused file changes nothing and says why next to the file picker (announced).
 */
export function AppBackup() {
  const state = useAppState()
  const t = useT()
  const act = useAct()
  const announce = useAnnounce()
  const [problem, setProblem] = useState<BackupProblem>()
  const [pending, setPending] = useState<{ kind: BackupKind; groups: Group[] }>()
  const close = () => setPending(undefined)

  const save = () => {
    const name = fileName(undefined, today(), 'json')
    download(name, backupText(state.data.groups, 'all', new Date()), 'application/json')
    announce(t.fileSaved(name))
  }

  /** Whether a load was made; a refusal (the file was checked already, so rare) is shown like a refused file. */
  const made = (result: DispatchResult): boolean => {
    if (result.ok || result.error === 'save-failed') return true
    setProblem({ ok: false, error: 'invalid-content', reason: result.error })
    return false
  }

  const importGroup = (group: Group, mode: ImportMode) => {
    const result = act({ type: 'import-group', group, mode })
    // Another window may have taken the name since the file was read: ask then too.
    if (!result.ok && result.error === 'duplicate-name' && mode === 'add') return setPending({ kind: 'group', groups: [group] })
    close()
    if (!made(result)) return
    // The history entry names the group as it was finally called, "Name (2)" for keep both.
    announce(describe(t, appStore().getState().history[0]))
    if (result.ok) act({ type: 'select-group', group: result.value! })
  }

  const replaceAll = (groups: Group[]) => {
    close()
    if (made(act({ type: 'replace-all', groups }))) announce(t.allReplaced(groups.length))
  }

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setProblem(undefined)
    let read: BackupRead = { ok: false, error: 'too-large' }
    if (file.size <= MAX_BACKUP_BYTES) {
      try {
        read = readBackup(await file.text())
      } catch {
        // The file went away or the browser could not read it.
        read = { ok: false, error: 'unreadable' }
      }
    }
    // Cleared so choosing the same file again is seen as a change.
    input.value = ''
    if (!read.ok) return setProblem(read)
    if (read.kind === 'all') setPending(read)
    else importGroup(read.groups[0], 'add')
  }

  const incoming = pending?.groups[0]
  return (
    <section className="panel" aria-labelledby="backup-title">
      <h2 id="backup-title">{t.backup}</h2>
      <p className="hint">{t.backupHint}</p>
      <button type="button" onClick={save}>
        {t.saveBackup}
      </button>
      <Field label={t.loadBackup} error={problem && problemText(t, problem)}>
        {(control) => <input {...control} type="file" accept=".json,application/json" onChange={pick} />}
      </Field>
      <Dialog open={pending?.kind === 'all'} title={t.replaceAllTitle} onClose={close}>
        <p>{t.replaceAllBody(state.data.groups.length, pending?.groups.length ?? 0)}</p>
        <div className="actions">
          <button type="button" onClick={close}>
            {t.cancel}
          </button>
          <button type="button" className="danger" onClick={() => replaceAll(pending!.groups)}>
            {t.replaceAll}
          </button>
        </div>
      </Dialog>
      <Dialog open={pending?.kind === 'group'} title={t.clashTitle(incoming?.name ?? '')} onClose={close}>
        <p>{t.clashBody}</p>
        <div className="actions">
          <button type="button" onClick={close}>
            {t.cancel}
          </button>
          <button type="button" onClick={() => importGroup(incoming!, 'keep-both')}>
            {t.keepBoth}
          </button>
          <button type="button" className="danger" onClick={() => importGroup(incoming!, 'replace')}>
            {t.replaceGroup}
          </button>
        </div>
      </Dialog>
    </section>
  )
}

/**
 * Shown while saved data could not be read at load: the app started empty and the old text was kept.
 * Offers that text as a download and a dismiss button; dismissing moves focus to the groups heading.
 */
export function RecoveredNotice() {
  const { recovered } = useAppState()
  const t = useT()
  const act = useAct()
  const announce = useAnnounce()
  if (!recovered) return null
  const save = () => {
    const name = `tab-unreadable-${today(new Date(recovered.time))}.json`
    download(name, recovered.text, 'application/json')
    announce(t.fileSaved(name))
  }
  const dismiss = () => {
    act({ type: 'dismiss-recovered' })
    document.getElementById('groups-title')?.focus()
  }
  return (
    <div className="banner warning">
      <p>{t.recovered}</p>
      <div className="row-actions">
        <button type="button" onClick={save}>
          {t.downloadRecovered}
        </button>
        <button type="button" onClick={dismiss}>
          {t.dismiss}
        </button>
      </div>
    </div>
  )
}

/** One group's backup and its expenses as a spreadsheet, for the group's settings. */
export function GroupExport({ group }: { group: Group }) {
  const t = useT()
  const announce = useAnnounce()
  const save = (name: string, text: string, type: string) => {
    download(name, text, type)
    announce(t.fileSaved(name))
  }
  return (
    <div className="row-actions">
      <button type="button" onClick={() => save(fileName(group.name, today(), 'json'), backupText([group], 'group', new Date()), 'application/json')}>
        {t.saveGroupBackup}
      </button>
      <button type="button" onClick={() => save(fileName(group.name, today(), 'csv'), expensesCsv(group, t), 'text/csv;charset=utf-8')}>
        {t.exportCsv}
      </button>
    </div>
  )
}

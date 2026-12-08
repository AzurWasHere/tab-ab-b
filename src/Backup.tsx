import { useRef, useState, type ChangeEvent } from 'react'
import { downloadBackup, readBackup } from './backup.ts'
import type { TabState } from './tab/index.ts'

type Props = { tab: TabState; onLoad: (next: TabState) => void }

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "Backup" section: save the whole state to a file, or replace it from one. */
export function Backup({ tab, onLoad }: Props) {
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  function save() {
    setError(null)
    setStatus(`Downloading ${downloadBackup(tab)}.`)
  }

  async function load(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Reset so choosing the same file again still fires a change.
    event.target.value = ''
    if (!file) return
    setStatus(null)
    setError(null)
    const result = await readBackup(file)
    if (!result.ok) {
      setError(`That file couldn't be loaded. ${result.error} Nothing was changed.`)
      return
    }
    const hasData = tab.people.length > 0 || tab.expenses.length > 0
    if (hasData && !window.confirm('Replace all people and expenses here with the backup? This can\'t be undone.')) return
    onLoad(result.value)
    const { people, expenses } = result.value
    setStatus(`Backup loaded: ${count(people.length, 'person', 'people')}, ${count(expenses.length, 'expense', 'expenses')}.`)
  }

  return (
    <section aria-labelledby="backup-heading">
      <h2 id="backup-heading">Backup</h2>
      <p>Save everything to a file, or load a backup file to replace what is here.</p>
      <div className="actions row">
        <button type="button" onClick={save}>
          Save backup
        </button>
        <button type="button" className="secondary" onClick={() => fileRef.current?.click()}>
          Load backup
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={load} />
      </div>
      <div role="status">{status && <p className="notice">{status}</p>}</div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

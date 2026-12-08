import { useState } from 'react'
import { Backup } from './Backup.tsx'
import { Balances } from './Balances.tsx'
import { Expenses } from './Expenses.tsx'
import { People } from './People.tsx'
import { browserStorage, loadTab, saveTab } from './storage.ts'
import type { TabState } from './tab/index.ts'

const storage = browserStorage()

function App() {
  const [loaded] = useState(() => loadTab(storage))
  const [tab, setTab] = useState(loaded.state)
  const [saveNotice, setSaveNotice] = useState<string | null>(null)
  // Bumped when a backup replaces everything, so forms drop drafts and edits of data that is gone.
  const [generation, setGeneration] = useState(0)

  // Every change goes through here so it is saved; backup restore replaces the whole state with it too.
  function update(next: TabState) {
    setTab(next)
    if (loaded.canSave) setSaveNotice(saveTab(storage, next))
  }

  return (
    <>
      <header>
        <h1>Tab</h1>
        <p className="lead">Split shared costs with a group.</p>
      </header>
      <main>
        <div role="status">
          {loaded.notice && <p className="notice">{loaded.notice}</p>}
          {saveNotice && <p className="notice">{saveNotice}</p>}
        </div>
        <People key={`people-${generation}`} tab={tab} onChange={update} />
        <Expenses key={`expenses-${generation}`} tab={tab} onChange={update} />
        <Balances tab={tab} />
        <Backup
          tab={tab}
          onLoad={(next) => {
            update(next)
            setGeneration((g) => g + 1)
          }}
        />
      </main>
    </>
  )
}

export default App

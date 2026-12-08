import { useState } from 'react'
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

  // Every change goes through here so it is saved; slice 4's backup restore replaces the whole state with it too.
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
        <People tab={tab} onChange={update} />
        <Expenses tab={tab} onChange={update} />
        <Balances tab={tab} />
        {/* Slice 4: "Save backup" / "Load backup" controls go here, calling update() with the loaded state. */}
      </main>
    </>
  )
}

export default App

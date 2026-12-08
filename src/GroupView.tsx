import type { ReactNode } from 'react'
import { Balances, SettleUp } from './Balances'
import { Categories } from './Categories'
import { Expenses } from './Expenses'
import { GroupSettings } from './GroupSettings'
import { useT, type Messages } from './i18n'
import { Payments } from './Payments'
import { People } from './People'
import { Summary } from './Summary'
import type { Group } from './state/model'

interface Section {
  id: string
  title: (t: Messages) => string
  Component: (props: { group: Group }) => ReactNode
}

/**
 * The selected group's sections, in page order. Later features (people, categories, expenses,
 * payments and balances, search and summary) add an entry here, before the settings. Backup and export live in the settings.
 */
const SECTIONS: Section[] = [
  { id: 'people', title: (t) => t.people, Component: People },
  { id: 'balances', title: (t) => t.balances, Component: Balances },
  { id: 'settle-up', title: (t) => t.settleUp, Component: SettleUp },
  { id: 'expenses', title: (t) => t.expenses, Component: Expenses },
  { id: 'payments', title: (t) => t.payments, Component: Payments },
  { id: 'summary', title: (t) => t.summary, Component: Summary },
  { id: 'categories', title: (t) => t.categoryList, Component: Categories },
  { id: 'settings', title: (t) => t.groupSettings, Component: GroupSettings },
]

export function GroupView({ group }: { group: Group }) {
  const t = useT()
  return (
    <article className="group" aria-labelledby="group-title">
      <header className="group-head">
        <h2 id="group-title">{group.name}</h2>
        <p className="muted">
          {t.homeCurrency}: {group.currency}
        </p>
      </header>
      {SECTIONS.map(({ id, title, Component }) => (
        <section key={id} className="panel" aria-labelledby={`section-${id}`}>
          <h3 id={`section-${id}`}>{title(t)}</h3>
          <Component group={group} />
        </section>
      ))}
    </article>
  )
}

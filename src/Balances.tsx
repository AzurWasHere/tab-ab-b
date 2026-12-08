import { balances, formatCents, settle, type TabState } from './tab/index.ts'

type Props = { tab: TabState }

/** "Balances" and "Settle up" sections, derived from `tab` on every render. */
export function Balances({ tab }: Props) {
  const net = balances(tab)
  const transfers = settle(net)
  const empty =
    tab.people.length === 0
      ? 'Add people and expenses to see who owes what.'
      : tab.expenses.length === 0
        ? 'No expenses yet, so everyone is settled up.'
        : null

  return (
    <>
      <section aria-labelledby="balances-heading">
        <h2 id="balances-heading">Balances</h2>
        {empty ? (
          <p className="empty">{empty}</p>
        ) : (
          <ul className="list">
            {net.map(({ person, cents }) => (
              <li key={person.id} className="item-row">
                <span className="item-title">{person.name}</span>
                {cents === 0 ? (
                  <span>is settled up</span>
                ) : (
                  <span>
                    {cents > 0 ? 'is owed ' : 'owes '}
                    <span className="amount">{formatCents(Math.abs(cents))}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="settle-heading">
        <h2 id="settle-heading">Settle up</h2>
        {empty ? (
          <p className="empty">{empty}</p>
        ) : transfers.length === 0 ? (
          <p className="empty">Everyone is settled up.</p>
        ) : (
          <ul className="list">
            {transfers.map(({ from, to, cents }) => (
              <li key={`${from.id}-${to.id}`} className="item-row">
                <span>
                  <span className="item-title">{from.name}</span> pays <span className="item-title">{to.name}</span>
                </span>
                <span className="amount">{formatCents(cents)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

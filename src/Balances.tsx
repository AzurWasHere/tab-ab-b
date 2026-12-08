import { useEffect, useRef, useState } from 'react'
import { useAnnounce, useChange } from './act'
import { today } from './domain/dates'
import { settleUp, type ExpenseError, type Transfer } from './domain/ledger'
import { formatAmount } from './domain/money'
import { compareByName } from './domain/shares'
import { errorText, formatDate, useT, type Messages } from './i18n'
import { groupBalances, type Group } from './state/model'

/** Why balances cannot be worked out: the expense the ledger refused (`at` indexes `group.expenses`) and the reason. */
function BalanceProblem({ group, error, at }: { group: Group; error: ExpenseError; at?: number }) {
  const t = useT()
  const description = (at !== undefined && group.expenses[at]?.description) || ''
  return <p className="field-error">{t.balancesError(description, errorText(t, { error }))}</p>
}

const amountText = (t: Messages, cents: number, currency: Group['currency']) => {
  const money = formatAmount(Math.abs(cents), currency, t.lang)
  return cents > 0 ? t.isOwed(money) : cents < 0 ? t.owes(money) : t.isEven
}

/** Each person's balance in the home currency, alphabetical, in words ("owes", "is owed", "is even"), including people who left. */
export function Balances({ group }: { group: Group }) {
  const t = useT()
  if (group.people.length === 0) return <p className="muted">{t.noPeople}</p>
  const result = groupBalances(group)
  if (!result.ok) return <BalanceProblem group={group} error={result.error} at={result.at} />
  const left = (id: string) => group.people.find((p) => p.id === id)?.left
  return (
    <ul className="rows">
      {[...result.value]
        .sort((a, b) => compareByName(a.person, b.person))
        .map(({ person, amount }) => (
          <li key={person.id}>
            <div className="row-text">
              <span className="row-head">
                <span className="row-name">{person.name}</span>
                <span className="row-amount">{amountText(t, amount, group.currency)}</span>
              </span>
              {left(person.id) && <span className="muted">{t.leftOn(formatDate(left(person.id)!, t.lang))}</span>}
            </div>
          </li>
        ))}
    </ul>
  )
}

/**
 * The payments that even everyone out (`settleUp`), each with "Mark as paid", which records it dated today as one
 * undoable change. Focus then moves to the suggestion now in that place, or to "Everyone is even" when none is left.
 */
export function SettleUp({ group }: { group: Group }) {
  const t = useT()
  const change = useChange()
  const announce = useAnnounce()
  const list = useRef<HTMLUListElement>(null)
  const even = useRef<HTMLParagraphElement>(null)
  // The row index whose button gets focus after a suggestion is marked as paid; a new object each time.
  const [focusAt, setFocusAt] = useState<{ index: number }>()

  useEffect(() => {
    if (!focusAt) return
    const buttons = list.current?.querySelectorAll('button')
    ;(buttons?.[Math.min(focusAt.index, buttons.length - 1)] ?? even.current)?.focus()
  }, [focusAt])

  if (group.people.length === 0) return <p className="muted">{t.noPeople}</p>
  const result = groupBalances(group)
  if (!result.ok) return <BalanceProblem group={group} error={result.error} at={result.at} />
  const transfers = settleUp(result.value)
  if (transfers.length === 0)
    return (
      <p ref={even} tabIndex={-1}>
        {t.allEven}
      </p>
    )

  const money = (cents: number) => formatAmount(cents, group.currency, t.lang)
  const markPaid = (s: Transfer, index: number) => {
    const payment = { from: s.from.id, to: s.to.id, amount: s.amount, date: today() }
    const refusal = change({ type: 'add-payment', group: group.id, payment }, t.paymentAdded(s.from.name, s.to.name, money(s.amount)))
    if (refusal) announce(errorText(t, refusal))
    else setFocusAt({ index })
  }

  return (
    <div className="stack">
      <p className="hint">{t.settleHint}</p>
      <ul ref={list} className="rows">
        {transfers.map((s, i) => {
          const id = `settle-${s.from.id}-${s.to.id}`
          return (
            <li key={id}>
              <span id={id} className="row-text row-name">
                {t.pays(s.from.name, s.to.name, money(s.amount))}
              </span>
              <div className="row-actions">
                <button type="button" aria-describedby={id} onClick={() => markPaid(s, i)}>
                  {t.markPaid}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

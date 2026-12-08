import { compareNames, type Person, type TabState } from './model.ts'
import { splitExpense } from './money.ts'

/** Net position: positive = is owed money, negative = owes money. */
export type Balance = { person: Person; cents: number }

export type Transfer = { from: Person; to: Person; cents: number }

export type Check = { ok: true } | { ok: false; error: string }

/** Each person's paid minus owed share, in `state.people` order. Sums to 0. */
export function balances(state: TabState): Balance[] {
  const net = new Map(state.people.map((p) => [p.id, 0]))
  const byId = new Map(state.people.map((p) => [p.id, p]))
  for (const e of state.expenses) {
    net.set(e.paidBy, (net.get(e.paidBy) ?? 0) + e.amountCents)
    const sharers = e.sharedWith.flatMap((id) => byId.get(id) ?? [])
    for (const share of splitExpense(e.amountCents, sharers)) {
      net.set(share.person.id, (net.get(share.person.id) ?? 0) - share.cents)
    }
  }
  return state.people.map((person) => ({ person, cents: net.get(person.id) ?? 0 }))
}

/**
 * Greedy settle-up: the biggest debtor pays the biggest creditor the smaller
 * of the two amounts, until everyone is even. Ties go alphabetically.
 */
export function settle(balances: Balance[]): Transfer[] {
  const open = balances.map((b) => ({ ...b }))
  const transfers: Transfer[] = []
  const pick = (sign: 1 | -1) =>
    open
      .filter((b) => b.cents * sign > 0)
      .sort((a, b) => b.cents * sign - a.cents * sign || compareNames(a.person.name, b.person.name))[0]
  for (;;) {
    const debtor = pick(-1)
    const creditor = pick(1)
    if (!debtor || !creditor) return transfers
    const cents = Math.min(-debtor.cents, creditor.cents)
    transfers.push({ from: debtor.person, to: creditor.person, cents })
    debtor.cents += cents
    creditor.cents -= cents
  }
}

/** A person can only be removed when no expense mentions them. */
export function canRemovePerson(state: TabState, id: string): Check {
  const used = state.expenses.filter((e) => e.paidBy === id || e.sharedWith.includes(id))
  if (used.length === 0) return { ok: true }
  const name = state.people.find((p) => p.id === id)?.name ?? 'This person'
  const count = used.length === 1 ? '1 expense' : `${used.length} expenses`
  const list = used.map((e) => `"${e.description}"`).join(', ')
  return {
    ok: false,
    error: `${name} can't be removed because they are in ${count}: ${list}. Change or delete ${used.length === 1 ? 'it' : 'those'} first.`,
  }
}

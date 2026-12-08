import { describe, expect, it } from 'vitest'
import {
  balances,
  canRemovePerson,
  settle,
  splitExpense,
  type Balance,
  type Person,
  type TabState,
} from './index.ts'

const amy = { id: 'a', name: 'amy' }
const bob = { id: 'b', name: 'Bob' }
const cal = { id: 'c', name: 'Cal' }

function tab(people: Person[], expenses: TabState['expenses']): TabState {
  return { version: 1, people, expenses }
}

const names = (transfers: ReturnType<typeof settle>) =>
  transfers.map((t) => `${t.from.name} pays ${t.to.name} ${t.cents}`)

describe('balances', () => {
  it('nets paid minus owed share, with leftover cents by alphabet', () => {
    const state = tab([cal, bob, amy], [
      { id: 'e1', description: 'Dinner', amountCents: 1000, paidBy: 'c', sharedWith: ['c', 'b', 'a'] },
    ])
    expect(balances(state)).toEqual([
      { person: cal, cents: 1000 - 333 },
      { person: bob, cents: -333 },
      { person: amy, cents: -334 },
    ])
  })

  it('lets the payer be outside the sharers', () => {
    const state = tab([amy, bob], [
      { id: 'e1', description: 'Gift', amountCents: 500, paidBy: 'a', sharedWith: ['b'] },
    ])
    expect(balances(state).map((b) => b.cents)).toEqual([500, -500])
  })

  it('gives zero to people in no expense', () => {
    expect(balances(tab([amy], []))).toEqual([{ person: amy, cents: 0 }])
  })
})

describe('settle', () => {
  it('has the biggest debtor pay the biggest creditor, repeatedly', () => {
    const d = { id: 'd', name: 'Dee' }
    const input: Balance[] = [
      { person: amy, cents: -700 },
      { person: bob, cents: -300 },
      { person: cal, cents: 600 },
      { person: d, cents: 400 },
    ]
    expect(names(settle(input))).toEqual(['amy pays Cal 600', 'Bob pays Dee 300', 'amy pays Dee 100'])
    expect(input[0].cents).toBe(-700) // input untouched
  })

  it('breaks debtor ties alphabetically, not by input order', () => {
    const input: Balance[] = [
      { person: cal, cents: 1000 },
      { person: bob, cents: -500 },
      { person: amy, cents: -500 },
    ]
    expect(names(settle(input))).toEqual(['amy pays Cal 500', 'Bob pays Cal 500'])
  })

  it('breaks creditor ties alphabetically, ignoring case', () => {
    const input: Balance[] = [
      { person: cal, cents: -600 },
      { person: bob, cents: 300 },
      { person: amy, cents: 300 },
    ]
    expect(names(settle(input))).toEqual(['Cal pays amy 300', 'Cal pays Bob 300'])
  })

  it('returns nothing when everyone is even', () => {
    expect(settle([{ person: amy, cents: 0 }, { person: bob, cents: 0 }])).toEqual([])
    expect(settle([])).toEqual([])
  })
})

describe('canRemovePerson', () => {
  const state = tab([amy, bob, cal], [
    { id: 'e1', description: 'Dinner', amountCents: 900, paidBy: 'a', sharedWith: ['a', 'b'] },
    { id: 'e2', description: 'Taxi', amountCents: 300, paidBy: 'b', sharedWith: ['a', 'b'] },
  ])

  it('allows someone in no expense', () => {
    expect(canRemovePerson(state, 'c')).toEqual({ ok: true })
  })

  it('names how many and which expenses block removal', () => {
    expect(canRemovePerson(state, 'a')).toEqual({
      ok: false,
      error: 'amy can\'t be removed because they are in 2 expenses: "Dinner", "Taxi". Change or delete those first.',
    })
    const one = tab([amy, bob], [state.expenses[0]])
    expect(canRemovePerson(one, 'b')).toEqual({
      ok: false,
      error: 'Bob can\'t be removed because they are in 1 expense: "Dinner". Change or delete it first.',
    })
  })
})

// Small seeded PRNG so the generated cases are the same on every run.
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('generated cases', () => {
  it('shares sum to the amount; balances sum to 0; settling zeroes everyone', () => {
    const rand = rng(42)
    const int = (max: number) => Math.floor(rand() * max)
    for (let run = 0; run < 500; run++) {
      const people = Array.from({ length: 1 + int(8) }, (_, i) => ({
        id: `p${i}`,
        name: ['ann', 'Ann B', 'bo', 'Cy', 'dee', 'Ed', 'fay', 'Gus'][i],
      }))
      const expenses = Array.from({ length: int(12) }, (_, i) => {
        const sharedWith = people.filter(() => rand() < 0.6).map((p) => p.id)
        if (sharedWith.length === 0) sharedWith.push(people[int(people.length)].id)
        const amountCents = 1 + int(rand() < 0.1 ? 100_000_000 : 10_000)
        return { id: `e${i}`, description: `E${i}`, amountCents, paidBy: people[int(people.length)].id, sharedWith }
      })

      for (const e of expenses) {
        const shares = splitExpense(e.amountCents, people.filter((p) => e.sharedWith.includes(p.id)))
        expect(shares.reduce((sum, s) => sum + s.cents, 0)).toBe(e.amountCents)
        const cents = shares.map((s) => s.cents)
        expect(Math.max(...cents) - Math.min(...cents)).toBeLessThanOrEqual(1)
      }

      const bal = balances(tab(people, expenses))
      expect(bal.reduce((sum, b) => sum + b.cents, 0)).toBe(0)

      const net = new Map(bal.map((b) => [b.person.id, b.cents]))
      for (const t of settle(bal)) {
        expect(t.from.id).not.toBe(t.to.id)
        expect(t.cents).toBeGreaterThan(0)
        expect(Number.isInteger(t.cents)).toBe(true)
        net.set(t.from.id, net.get(t.from.id)! + t.cents)
        net.set(t.to.id, net.get(t.to.id)! - t.cents)
      }
      expect([...net.values()].every((c) => c === 0)).toBe(true)
    }
  })
})

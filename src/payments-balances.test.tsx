// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Balances, SettleUp } from './Balances'
import { today } from './domain/dates'
import { formatDate } from './i18n'
import { Payments } from './Payments'
import type { Group } from './state/model'
import { appStore, dispatch, selectedGroup, useAppState } from './state/store'

beforeAll(() => {
  // jsdom has no showModal/close.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
})
afterEach(cleanup)

let n = 0
beforeEach(() => {
  act(() => {
    dispatch({ type: 'set-language', language: 'en' })
    const created = dispatch({ type: 'create-group', name: `Settle ${++n}`, currency: 'USD' })
    if (created.ok) dispatch({ type: 'select-group', group: created.value! })
  })
})

const group = () => selectedGroup(appStore().getState())!
const idOf = (name: string) => group().people.find((p) => p.name === name)!.id

function addPeople(...names: string[]) {
  act(() => names.forEach((name) => dispatch({ type: 'add-person', group: group().id, name })))
}

/** `payer` paid `amount` cents in USD, shared evenly by `sharers`. */
function addExpense(payer: string, amount: number, sharers: string[]) {
  act(() => {
    dispatch({
      type: 'add-expense',
      group: group().id,
      expense: {
        description: 'Dinner',
        date: '2026-03-01',
        category: group().categories[0].id,
        amount,
        currency: 'USD',
        payers: [{ person: idOf(payer), amount }],
        split: { kind: 'even', people: sharers.map(idOf) },
      },
    })
  })
}

function Sections() {
  const g = selectedGroup(useAppState())!
  return (
    <>
      <Balances group={g} />
      <SettleUp group={g} />
      <Payments group={g} />
    </>
  )
}

const rowOf = (text: string | RegExp) => screen.getByText(text).closest('li')!
const dialog = () => within(screen.getByRole('dialog', { hidden: true }))
const type = (label: string, text: string) => fireEvent.change(dialog().getByLabelText(label, { exact: false }), { target: { value: text } })

describe('Balances and settle up', () => {
  it('says who owes and who is owed in words, alphabetically, including someone who left', () => {
    addPeople('cy', 'Bob', 'Ana', 'Dee')
    act(() => void dispatch({ type: 'set-left', group: group().id, id: idOf('Dee'), date: '2026-03-01' }))
    addExpense('cy', 3000, ['Ana', 'Bob', 'cy'])
    render(<Sections />)
    const rows = within(screen.getAllByRole('list')[0]).getAllByRole('listitem')
    expect(rows.map((r) => r.textContent)).toEqual([
      'Anaowes $10.00',
      'Bobowes $10.00',
      'cyis owed $20.00',
      `Deeis evenLeft on ${formatDate('2026-03-01', 'en')}`,
    ])
  })

  it('breaks ties alphabetically and says when everyone is even', () => {
    addPeople('Cy', 'Bob', 'Ana')
    render(<Sections />)
    expect(screen.getByText('Everyone is even.')).toBeTruthy()
    addExpense('Cy', 3000, ['Ana', 'Bob', 'Cy'])
    const list = within(screen.getAllByRole('list')[1])
    expect(list.getAllByRole('listitem').map((r) => r.textContent)).toEqual(['Ana pays Cy $10.00Mark as paid', 'Bob pays Cy $10.00Mark as paid'])
  })

  it('marks a suggestion as paid: records it dated today as one undoable step, then moves focus', () => {
    addPeople('Ana', 'Bob', 'Cy')
    addExpense('Cy', 3000, ['Ana', 'Bob', 'Cy'])
    render(<Sections />)
    fireEvent.click(within(rowOf('Ana pays Cy $10.00')).getByText('Mark as paid'))
    expect(group().payments).toEqual([expect.objectContaining({ from: idOf('Ana'), to: idOf('Cy'), amount: 1000, date: today() })])
    expect(screen.queryByText('Ana pays Cy $10.00')).toBeNull()
    expect(rowOf('Ana').textContent).toBe('Anais even')
    const next = within(rowOf('Bob pays Cy $10.00')).getByText('Mark as paid')
    expect(document.activeElement).toBe(next)
    expect(rowOf('Ana paid Cy').textContent).toContain('$10.00')

    fireEvent.click(next)
    expect(document.activeElement).toBe(screen.getByText('Everyone is even.'))

    act(() => void dispatch({ type: 'undo' }))
    expect(group().payments).toHaveLength(1)
    expect(screen.getByText('Bob pays Cy $10.00')).toBeTruthy()
  })

  it('shows a clear message instead of balances when an expense cannot be worked out', () => {
    addPeople('Ana')
    addExpense('Ana', 1000, ['Ana'])
    const broken: Group = { ...group(), expenses: group().expenses.map((e) => ({ ...e, currency: 'EUR' as const, rate: undefined })) }
    render(
      <>
        <Balances group={broken} />
        <SettleUp group={broken} />
      </>,
    )
    expect(screen.getAllByText(/Balances cannot be worked out: the expense “Dinner” has a problem. Enter the exchange rate/)).toHaveLength(2)
  })
})

describe('Payments', () => {
  it('needs two people', () => {
    addPeople('Ana')
    render(<Payments group={group()} />)
    expect(screen.getByText('Add at least two people to record a payment.')).toBeTruthy()
  })

  it('shows errors next to their fields, then records, lists newest first, edits and deletes after asking', () => {
    addPeople('Ana', 'Bob')
    render(<Sections />)
    expect(screen.getByText('No payments yet.')).toBeTruthy()
    fireEvent.click(screen.getByText('Record payment'))
    expect((dialog().getByLabelText('Date', { exact: false }) as HTMLInputElement).value).toBe(formatDate(today(), 'en'))
    fireEvent.change(dialog().getByLabelText('Paid to'), { target: { value: idOf('Ana') } })
    type('Date', '02/30/2026')
    fireEvent.click(dialog().getByText('Add'))
    const alerts = () => dialog().getAllByRole('alert').map((a) => a.textContent)
    expect(alerts()).toEqual(['Enter a number.', 'Enter a real date as mm/dd/yyyy.'])
    expect(document.activeElement).toBe(dialog().getByLabelText('Amount (USD)'))
    type('Amount (USD)', '12.50')
    type('Date', '03/02/2026')
    fireEvent.click(dialog().getByText('Add'))
    expect(alerts()).toEqual(['The payer and the receiver must be different people.'])
    expect(dialog().getByLabelText('Paid to').getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(dialog().getByLabelText('Paid to'))
    fireEvent.change(dialog().getByLabelText('Paid to'), { target: { value: idOf('Bob') } })
    expect(dialog().queryByRole('alert')).toBeNull()
    fireEvent.click(dialog().getByText('Add'))
    expect(group().payments).toEqual([expect.objectContaining({ from: idOf('Ana'), to: idOf('Bob'), amount: 1250, date: '2026-03-02' })])
    expect(rowOf('Ana').textContent).toBe('Anais owed $12.50')

    act(() => void dispatch({ type: 'add-payment', group: group().id, payment: { from: idOf('Bob'), to: idOf('Ana'), amount: 500, date: '2026-03-05' } }))
    const payments = within(screen.getAllByRole('list').at(-1)!).getAllByRole('listitem')
    expect(payments.map((r) => r.textContent?.split('Edit')[0])).toEqual([
      `Bob paid Ana$5.00${formatDate('2026-03-05', 'en')}`,
      `Ana paid Bob$12.50${formatDate('2026-03-02', 'en')}`,
    ])

    fireEvent.click(within(rowOf('Ana paid Bob')).getByText('Edit'))
    expect((dialog().getByLabelText('Amount (USD)') as HTMLInputElement).value).toBe('12.50')
    type('Amount (USD)', '20')
    fireEvent.click(dialog().getByText('Save'))
    expect(group().payments.find((p) => p.from === idOf('Ana'))!.amount).toBe(2000)

    fireEvent.click(within(rowOf('Ana paid Bob')).getByText('Delete'))
    expect(dialog().getByText('Delete the payment from Ana to Bob?')).toBeTruthy()
    fireEvent.click(dialog().getByText('Cancel'))
    expect(group().payments).toHaveLength(2)
    fireEvent.click(within(rowOf('Ana paid Bob')).getByText('Delete'))
    fireEvent.click(dialog().getByText('Delete'))
    expect(group().payments).toHaveLength(1)
    expect(screen.queryByText('Ana paid Bob')).toBeNull()
  })
})

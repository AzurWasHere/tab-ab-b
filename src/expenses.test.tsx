// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Expenses } from './Expenses'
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
    const created = dispatch({ type: 'create-group', name: `Expenses ${++n}`, currency: 'USD' })
    if (created.ok) dispatch({ type: 'select-group', group: created.value! })
  })
})

const group = () => selectedGroup(appStore().getState())!
const addPeople = (...names: string[]) => act(() => names.forEach((name) => dispatch({ type: 'add-person', group: group().id, name })))

function Selected() {
  return <Expenses group={selectedGroup(useAppState())!} />
}

const dialog = () => within(screen.getByRole('dialog', { hidden: true }))
const type = (label: string, text: string) => fireEvent.change(dialog().getByLabelText(label), { target: { value: text } })

describe('Expenses', () => {
  it('asks for people first, then says there are no expenses', () => {
    render(<Selected />)
    expect(screen.getByText(/Add people first/)).toBeTruthy()
    addPeople('Ana')
    expect(screen.getByText('No expenses yet.')).toBeTruthy()
  })

  it('refuses an exact split that does not add up next to the shares, then saves it fixed', () => {
    addPeople('Ana', 'Bob')
    render(<Selected />)
    fireEvent.click(screen.getByText('Add expense'))
    type('Description', 'Dinner')
    type('Amount', '30')
    fireEvent.click(dialog().getByLabelText('Exact amounts'))
    type('Ana', '20')
    type('Bob', '5')
    expect(dialog().getByText('Left to assign: $5.00')).toBeTruthy()
    fireEvent.click(dialog().getByText('Add'))
    expect(dialog().getByRole('alert').textContent).toMatch(/must add up exactly/)
    expect(group().expenses).toHaveLength(0)
    type('Bob', '10')
    expect(dialog().queryByRole('alert')).toBeNull()
    fireEvent.click(dialog().getByText('Add'))
    expect(group().expenses[0].split).toMatchObject({ kind: 'exact' })
    const row = screen.getByText('Dinner').closest('li')!
    expect(row.textContent).toContain('Shares: Ana $20.00, Bob $10.00')
    expect(row.textContent).toContain('Paid by Ana')
  })

  it('shows the rate as 1 EUR = ? USD and the converted amount, and lists both amounts', () => {
    addPeople('Ana')
    render(<Selected />)
    fireEvent.click(screen.getByText('Add expense'))
    type('Description', 'Museum')
    type('Amount', '10')
    fireEvent.change(dialog().getByLabelText('Currency'), { target: { value: 'EUR' } })
    type('1 EUR = ? USD', '1.085')
    expect(dialog().getByText('In the home currency: $10.85')).toBeTruthy()
    fireEvent.click(dialog().getByText('Add'))
    expect(screen.getByText('Museum').closest('li')!.textContent).toContain('€10.00 ($10.85)')
  })

  it('deletes after confirmation', () => {
    addPeople('Ana')
    render(<Selected />)
    fireEvent.click(screen.getByText('Add expense'))
    type('Description', 'Taxi')
    type('Amount', '12')
    fireEvent.click(dialog().getByText('Add'))
    fireEvent.click(within(screen.getByText('Taxi').closest('li')!).getByText('Delete'))
    expect(dialog().getByText('You can undo this.')).toBeTruthy()
    fireEvent.click(dialog().getByText('Delete'))
    expect(group().expenses).toHaveLength(0)
  })
})

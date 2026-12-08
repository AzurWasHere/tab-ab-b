// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticesContext } from './act'
import { Expenses } from './Expenses'
import { Summary } from './Summary'
import { appStore, dispatch, selectedGroup, useAppState } from './state/store'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

let n = 0
beforeEach(() => {
  act(() => {
    dispatch({ type: 'set-language', language: 'en' })
    const created = dispatch({ type: 'create-group', name: `Search ${++n}`, currency: 'USD' })
    if (created.ok) dispatch({ type: 'select-group', group: created.value! })
    for (const name of ['Ana', 'Bob']) dispatch({ type: 'add-person', group: group().id, name })
  })
})

const group = () => selectedGroup(appStore().getState())!
const idOf = (name: string) => group().people.find((p) => p.name === name)!.id

function addExpense(description: string, date: string, amount: number, payer: string, category = 0) {
  act(() => {
    dispatch({
      type: 'add-expense',
      group: group().id,
      expense: {
        description,
        date,
        category: group().categories[category].id,
        amount,
        currency: 'USD',
        payers: [{ person: idOf(payer), amount }],
        split: { kind: 'even', people: [idOf(payer)] },
      },
    })
  })
}

function Sections({ announce = () => {} }: { announce?: (text: string) => void }) {
  const g = selectedGroup(useAppState())!
  return (
    <NoticesContext.Provider value={{ act: dispatch, announce }}>
      <Expenses group={g} />
      <Summary group={g} />
    </NoticesContext.Provider>
  )
}

describe('search and filters', () => {
  it('finds accented text, combines filters, totals what is listed and announces it once typing settles', () => {
    vi.useFakeTimers()
    addExpense('Café', '2026-01-05', 450, 'Ana')
    addExpense('Taxi', '2026-02-10', 2000, 'Bob', 1)
    const announce = vi.fn()
    render(<Sections announce={announce} />)
    expect(screen.getByText('2 expenses, total $24.50')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'c' } })
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'cafe' } })
    expect(screen.getByText('1 expense, total $4.50')).toBeTruthy()
    expect(announce).not.toHaveBeenCalled()
    act(() => vi.runAllTimers())
    expect(announce).toHaveBeenCalledTimes(1)
    expect(announce).toHaveBeenCalledWith('1 expense, total $4.50')

    fireEvent.change(screen.getByLabelText('Person'), { target: { value: idOf('Bob') } })
    expect(screen.getByText('No expenses match these filters.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()

    fireEvent.click(screen.getByText('Clear filters'))
    expect((screen.getByLabelText('Search') as HTMLInputElement).value).toBe('')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '02/01/2026' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '02/10/2026' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: group().categories[1].id } })
    expect(screen.getByText('1 expense, total $20.00')).toBeTruthy()
    expect(screen.getByText('Taxi')).toBeTruthy()
    expect(screen.queryByText('Café')).toBeNull()
  })
})

describe('summary', () => {
  it('sums per category, largest first, and per month, newest first, each with a total', () => {
    addExpense('Café', '2026-01-05', 450, 'Ana')
    addExpense('Taxi', '2026-02-10', 2000, 'Bob', 1)
    addExpense('Lunch', '2026-02-11', 1000, 'Ana')
    render(<Sections />)
    const rows = (caption: string) =>
      within(screen.getByRole('table', { name: caption }))
        .getAllByRole('row')
        .map((r) => r.textContent)
    expect(rows('Spending by category')).toEqual(['CategoryAmount (USD)', 'Travel$20.00', 'Food$14.50', 'Total$34.50'])
    expect(rows('Spending by month')).toEqual(['MonthAmount (USD)', 'February 2026$30.00', 'January 2026$4.50', 'Total$34.50'])
  })
})

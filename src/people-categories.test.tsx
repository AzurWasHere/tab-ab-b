// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentType } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { Categories } from './Categories'
import { People } from './People'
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
    const created = dispatch({ type: 'create-group', name: `Trip ${++n}`, currency: 'USD' })
    if (created.ok) dispatch({ type: 'select-group', group: created.value! })
  })
})

const group = () => selectedGroup(appStore().getState())!

function Selected({ Section }: { Section: ComponentType<{ group: Group }> }) {
  return <Section group={selectedGroup(useAppState())!} />
}

const type = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } })
const row = (name: string) => screen.getByText(name).closest('li')!

/** Ana in a dinner on 2026-03-01 that she paid and shares alone. */
function anaInExpense() {
  act(() => {
    const ana = dispatch({ type: 'add-person', group: group().id, name: 'Ana' })
    const food = group().categories.find((c) => c.builtin === 'food')!.id
    const person = ana.ok ? ana.value! : ''
    dispatch({
      type: 'add-expense',
      group: group().id,
      expense: {
        description: 'Dinner',
        date: '2026-03-01',
        category: food,
        amount: 1000,
        currency: 'USD',
        payers: [{ person, amount: 1000 }],
        split: { kind: 'even', people: [person] },
      },
    })
  })
}

describe('People', () => {
  it('adds people and refuses a duplicate ignoring capitals and spaces, next to the field', () => {
    render(<Selected Section={People} />)
    type('Person’s name', ' Ana ')
    fireEvent.submit(screen.getByLabelText('Person’s name'))
    expect(group().people.map((p) => p.name)).toEqual(['Ana'])
    type('Person’s name', 'ANA  ')
    fireEvent.submit(screen.getByLabelText('Person’s name'))
    expect(screen.getByRole('alert').textContent).toMatch(/already used/)
    expect(screen.getByLabelText('Person’s name').getAttribute('aria-invalid')).toBe('true')
  })

  it('refuses a leave date before an expense the person is in, with the reason', () => {
    anaInExpense()
    render(<Selected Section={People} />)
    fireEvent.click(within(row('Ana')).getByText('Mark as left'))
    type('Leave date', '02/01/2026')
    fireEvent.click(screen.getByText('Save'))
    expect(screen.getByRole('alert').textContent).toBe('This person is in an expense dated after that day.')
    type('Leave date', '03/01/2026')
    fireEvent.click(screen.getByText('Save'))
    expect(group().people[0].left).toBe('2026-03-01')
    expect(row('Ana').textContent).toContain('Left on 03/01/2026')
  })

  it('says why a person cannot be removed, with counts, under their buttons', () => {
    anaInExpense()
    render(<Selected Section={People} />)
    fireEvent.click(within(row('Ana')).getByText('Remove'))
    fireEvent.click(within(screen.getByRole('dialog', { hidden: true })).getByText('Remove'))
    const alert = within(row('Ana')).getByRole('alert')
    expect(alert.textContent).toBe('This person is in expenses, so they cannot be removed. It appears in: 1 expense.')
    expect(group().people).toHaveLength(1)
  })

  it('renames; an unchanged name makes no change', () => {
    act(() => void dispatch({ type: 'add-person', group: group().id, name: 'Ana' }))
    render(<Selected Section={People} />)
    const before = appStore().getState().history.length
    fireEvent.click(within(row('Ana')).getByText('Rename'))
    fireEvent.click(screen.getByText('Save'))
    expect(appStore().getState().history).toHaveLength(before)
    fireEvent.click(within(row('Ana')).getByText('Rename'))
    type('Name', 'Anna')
    fireEvent.click(screen.getByText('Save'))
    expect(group().people[0].name).toBe('Anna')
  })
})

describe('Categories', () => {
  it('offers no rename or delete for Other, and says why', () => {
    render(<Selected Section={Categories} />)
    expect(within(row('Other')).queryAllByRole('button')).toHaveLength(0)
    expect(row('Other').textContent).toMatch(/cannot be renamed or deleted/)
    expect(screen.getAllByText('Delete')).toHaveLength(4)
  })

  it('shows the starting categories in Spanish and refuses their names in either language', () => {
    act(() => void dispatch({ type: 'set-language', language: 'es' }))
    render(<Selected Section={Categories} />)
    expect(screen.getByText('Comida')).toBeTruthy()
    type('Nombre de la categoría', 'food')
    fireEvent.submit(screen.getByLabelText('Nombre de la categoría'))
    expect(screen.getByRole('alert').textContent).toMatch(/ya está en uso/)
  })

  it('deletes after confirmation and moves its expenses to Other', () => {
    anaInExpense()
    render(<Selected Section={Categories} />)
    fireEvent.click(within(row('Food')).getByText('Delete'))
    expect(screen.getByText('Its expenses move to Other. You can undo this.')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('dialog', { hidden: true })).getByText('Delete'))
    const other = group().categories.find((c) => c.builtin === 'other')!.id
    expect(group().expenses[0].category).toBe(other)
    expect(screen.queryByText('Food')).toBeNull()
  })
})

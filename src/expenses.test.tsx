// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addDays, today } from './domain/dates'
import { Expenses } from './Expenses'
import { formatDate } from './i18n'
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

  it('builds a receipt line by line, points an error at its line, lists its lines and reopens it', () => {
    addPeople('Ana', 'Bob')
    render(<Selected />)
    fireEvent.click(screen.getByText('Add expense'))
    type('Description', 'Lunch')
    fireEvent.click(dialog().getByLabelText('Receipt'))
    expect(dialog().queryByLabelText('Amount')).toBeNull()
    const line = (n: number) => within(dialog().getByRole('group', { name: `Line ${n}`, hidden: true }))
    fireEvent.change(line(1).getByLabelText('Item'), { target: { value: 'Soup' } })
    fireEvent.change(line(1).getByLabelText('Price'), { target: { value: '3' } })
    fireEvent.click(dialog().getByText('Add line'))
    expect(document.activeElement).toBe(line(2).getByLabelText('Item'))
    fireEvent.change(line(2).getByLabelText('Price'), { target: { value: '4' } })
    fireEvent.click(line(2).getByLabelText('Ana'))
    type('Tip', '0')
    expect(dialog().getByText('Amount (lines + tax + tip): $7.00')).toBeTruthy()
    fireEvent.click(dialog().getByText('Add'))
    expect(line(2).getByRole('alert').textContent).toBe('Enter a name.')
    expect(group().expenses).toHaveLength(0)
    fireEvent.change(line(2).getByLabelText('Item'), { target: { value: 'Steak' } })
    fireEvent.click(dialog().getByText('Add'))
    expect(group().expenses[0]).toMatchObject({ amount: 700, split: { kind: 'receipt' } })
    const row = screen.getByText('Lunch').closest('li')!
    expect(row.textContent).toContain('Receipt, 2 lines')
    expect(row.textContent).toContain('Steak: $4.00, Bob')
    expect(row.textContent).toContain('Shares: Ana $1.50, Bob $5.50')
    fireEvent.click(within(row).getByText('Edit'))
    expect((line(2).getByLabelText('Item') as HTMLInputElement).value).toBe('Steak')
    fireEvent.click(line(1).getByText('Remove line 1'))
    expect(document.activeElement).toBe(line(1).getByLabelText('Item'))
    expect((line(1).getByLabelText('Item') as HTMLInputElement).value).toBe('Steak')
  })

  it('ties each group error to the inputs it is about and marks them invalid', () => {
    addPeople('Ana', 'Bob')
    render(<Selected />)
    /** The control is invalid and described by the alert with this text, alongside any description it had. */
    const linkedTo = (control: HTMLElement, text: RegExp) => {
      const alert = dialog().getAllByRole('alert').find((a) => text.test(a.textContent ?? ''))!
      expect(control.getAttribute('aria-invalid')).toBe('true')
      expect(control.getAttribute('aria-describedby')?.split(' ')).toContain(alert.id)
    }
    fireEvent.click(screen.getByText('Add expense'))
    type('Description', 'Dinner')
    type('Amount', '30')
    fireEvent.click(dialog().getByLabelText('Ana'))
    fireEvent.click(dialog().getByLabelText('Bob'))
    fireEvent.click(dialog().getByLabelText('Several people paid'))
    fireEvent.click(dialog().getByText('Add'))
    // Even split with nobody sharing: the checkboxes.
    const sharer = dialog().getAllByLabelText('Ana').find((e) => e.getAttribute('type') === 'checkbox')!
    linkedTo(sharer, /at least one person/)
    expect(document.activeElement).toBe(sharer)

    // Payers that do not add up: each payer's amount input.
    fireEvent.click(sharer)
    const [paidAna, paidBob] = dialog().getAllByRole('textbox').filter((e) => ['Ana', 'Bob'].includes(e.closest('.field')?.querySelector('label')?.textContent ?? ''))
    fireEvent.change(paidAna, { target: { value: '10' } })
    linkedTo(paidAna, /amounts paid must add up/)
    linkedTo(paidBob, /amounts paid must add up/)
    fireEvent.change(paidAna, { target: { value: '30' } })
    expect(paidAna.hasAttribute('aria-invalid')).toBe(false)
    expect(paidAna.hasAttribute('aria-describedby')).toBe(false)

    // Exact shares that do not add up: each share input.
    fireEvent.click(dialog().getByLabelText('Exact amounts'))
    const shares = within(dialog().getByRole('group', { name: 'Amount for each person', hidden: true }))
    fireEvent.change(shares.getByLabelText('Ana'), { target: { value: '5' } })
    linkedTo(shares.getByLabelText('Ana'), /shares must add up/)

    // A receipt line nobody shares: that line's checkboxes. It starts with the even split's sharers, Ana alone.
    fireEvent.click(dialog().getByLabelText('Receipt'))
    const line = within(dialog().getByRole('group', { name: 'Line 1', hidden: true }))
    fireEvent.change(line.getByLabelText('Item'), { target: { value: 'Soup' } })
    fireEvent.change(line.getByLabelText('Price'), { target: { value: '30' } })
    fireEvent.click(line.getByLabelText('Ana'))
    linkedTo(line.getByLabelText('Bob'), /at least one person/)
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

  describe('repeating', () => {
    const start = addDays(today(), -14)
    const en = (iso: string) => formatDate(iso, 'en')
    const rows = () => screen.getAllByText('Rent').map((el) => el.closest('li')!)
    const choose = (row: HTMLElement, button: string, scope: string) => {
      fireEvent.click(within(row).getByText(button))
      // Cancel, the safe choice, comes first.
      expect(dialog().getAllByRole('button', { hidden: true }).map((b) => b.textContent)).toEqual([
        'Cancel',
        'Just this one',
        'This one and all later ones',
      ])
      fireEvent.click(dialog().getByText(scope))
    }

    /** Weekly rent of 30 by Ana from two weeks ago: three copies, newest first in the list. */
    function addRent() {
      addPeople('Ana')
      render(<Selected />)
      fireEvent.click(screen.getByText('Add expense'))
      type('Description', 'Rent')
      type('Amount', '30')
      type('Date', en(start))
      expect(dialog().queryByLabelText('End date (optional)')).toBeNull()
      fireEvent.click(dialog().getByLabelText('Every week'))
      expect(dialog().getByText(/Copies up to today appear now/)).toBeTruthy()
      type('End date (optional)', en(addDays(start, -1)))
      fireEvent.click(dialog().getByText('Add'))
      expect(dialog().getByRole('alert').textContent).toMatch(/on or after the first date/)
      type('End date (optional)', '')
      fireEvent.click(dialog().getByText('Add'))
    }

    it('adds a weekly expense whose copies up to today appear at once, each saying it repeats', () => {
      addRent()
      expect(group().expenses.map((e) => e.date)).toEqual([start, addDays(start, 7), today()])
      expect(rows().map((r) => r.textContent?.includes('Repeats every week'))).toEqual([true, true, true])
    })

    it('changes just one copy into a plain expense, without the repeat fields', () => {
      addRent()
      choose(rows()[1], 'Edit', 'Just this one')
      expect(dialog().queryByText('Repeat')).toBeNull()
      expect(document.activeElement).toBe(dialog().getByLabelText('Description'))
      type('Amount', '35')
      fireEvent.click(dialog().getByText('Save'))
      expect(group().expenses.map((e) => [e.date, e.amount, e.series !== undefined])).toEqual([
        [start, 3000, true],
        [addDays(start, 7), 3500, false],
        [today(), 3000, true],
      ])
      expect(rows()[1].textContent).not.toContain('Repeats')
    })

    it('changes this and later copies, including the repeat, ending the old series before it', () => {
      addRent()
      choose(rows()[1], 'Edit', 'This one and all later ones')
      expect(dialog().getByLabelText('Every week')).toHaveProperty('checked', true)
      expect(dialog().queryByLabelText('Never')).toBeNull()
      type('Amount', '40')
      fireEvent.click(dialog().getByLabelText('Every month'))
      type('End date (optional)', en(addDays(start, 60)))
      fireEvent.click(dialog().getByText('Save'))
      expect(group().expenses.map((e) => [e.date, e.amount])).toEqual([
        [start, 3000],
        [addDays(start, 7), 4000],
      ])
      expect(group().series.map((s) => [s.every, s.until])).toEqual([
        ['week', addDays(start, 6)],
        ['month', addDays(start, 60)],
      ])
      expect(rows()[0].textContent).toContain(`Repeats every month until ${en(addDays(start, 60))}`)
    })

    it('deletes just one copy, or this and all later ones, after asking', () => {
      addRent()
      choose(rows()[0], 'Delete', 'Just this one')
      expect(group().expenses.map((e) => e.date)).toEqual([start, addDays(start, 7)])
      fireEvent.click(within(rows()[0]).getByText('Delete'))
      fireEvent.click(dialog().getByText('Cancel'))
      expect(group().expenses).toHaveLength(2)
      choose(rows()[1], 'Delete', 'This one and all later ones')
      expect(group().expenses).toHaveLength(0)
      expect(group().series).toHaveLength(0)
    })
  })
})

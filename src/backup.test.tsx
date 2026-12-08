// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticesContext } from './act'
import { AppBackup } from './Backup'
import { backupText } from './state/backup'
import { appStore, dispatch, selectedGroup } from './state/store'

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
let name = ''
beforeEach(() => {
  act(() => {
    dispatch({ type: 'set-language', language: 'en' })
    name = `Backup ${++n}`
    const created = dispatch({ type: 'create-group', name, currency: 'USD' })
    if (created.ok) dispatch({ type: 'select-group', group: created.value! })
  })
})

const data = () => appStore().getState().data
const clash = () => `A group named “${name}” already exists`
const dialog = (title: string) => within(screen.getByRole('dialog', { hidden: true, name: title }))

function setup() {
  const announce = vi.fn()
  render(
    <NoticesContext.Provider value={{ act: dispatch, announce }}>
      <AppBackup />
    </NoticesContext.Provider>,
  )
  const load = (text: string) =>
    fireEvent.change(screen.getByLabelText('Load a backup'), { target: { files: [new File([text], 'backup.json')] } })
  return { announce, load }
}

describe('loading a backup', () => {
  it('refuses a broken or wrong file with the reason, announced, and changes nothing', async () => {
    const { load } = setup()
    const before = data()
    load('{"app": "tab"')
    expect((await screen.findByRole('alert')).textContent).toBe('This file is not a Tab backup: it is not JSON. Nothing was changed.')
    load('{"hello": 1}')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('This file is not a Tab backup. Nothing was changed.'))
    const g = selectedGroup(appStore().getState())!
    load(backupText([{ ...g, payments: [{ id: 'p', from: 'x', to: 'y', amount: 1, date: '2026-01-01' }] }], 'group', new Date()))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(`This backup is damaged (group “${name}”)`))
    expect(data()).toBe(before)
  })

  it('asks on a name clash; keep both adds "Name (2)", selects it and is announced', async () => {
    const { announce, load } = setup()
    const g = selectedGroup(appStore().getState())!
    load(backupText([g], 'group', new Date()))
    await waitFor(() => expect(dialog(clash()).getByRole('heading', { hidden: true })).toBeTruthy())
    expect(dialog(clash()).getAllByRole('button', { hidden: true }).map((b) => b.textContent)).toEqual(['Cancel', 'Keep both', 'Replace it'])
    fireEvent.click(dialog(clash()).getByText('Keep both', { selector: 'button' }))
    expect(selectedGroup(appStore().getState())!.name).toBe(`${name} (2)`)
    expect(announce).toHaveBeenCalledWith(`Loaded group “${name} (2)” from a backup, keeping the old one too`)
  })

  it('asks before replacing everything, then replaces it in one undoable step', async () => {
    const { announce, load } = setup()
    const before = data()
    load(backupText([], 'all', new Date()))
    await waitFor(() => expect(dialog('Replace all data?').getByRole('heading', { hidden: true })).toBeTruthy())
    fireEvent.click(dialog('Replace all data?').getByText('Replace all data', { selector: 'button' }))
    expect(data().groups).toEqual([])
    expect(announce).toHaveBeenCalledWith('All data replaced by the backup: 0 groups.')
    act(() => void dispatch({ type: 'undo' }))
    expect(data()).toEqual(before)
  })
})

describe('a file the browser cannot read', () => {
  it('is refused with a message instead of an unhandled rejection', async () => {
    setup()
    const before = data()
    const file = new File(['{}'], 'gone.json')
    file.text = () => Promise.reject(new DOMException('gone', 'NotReadableError'))
    fireEvent.change(screen.getByLabelText('Load a backup'), { target: { files: [file] } })
    expect((await screen.findByRole('alert')).textContent).toBe('This file could not be read. Nothing was changed.')
    expect(data()).toBe(before)
  })
})

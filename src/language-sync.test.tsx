// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import App from './App'
import type { Language } from './state/model'
import { SETTINGS_KEY, appStore, dispatch } from './state/store'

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
    const created = dispatch({ type: 'create-group', name: `Sync ${++n}`, currency: 'USD' })
    if (!created.ok) throw new Error(created.error)
    dispatch({ type: 'select-group', group: created.value! })
    dispatch({ type: 'add-person', group: created.value!, name: 'Ana' })
  })
})

/** Another window saves a language and this window hears the `storage` event. */
function fromOtherWindow(language: Language) {
  act(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...appStore().getState().settings, version: 1, language }))
    appStore().receive(SETTINGS_KEY)
  })
}

const openDialog = () => document.querySelector<HTMLDialogElement>('dialog[open]')

it('waits for open dialogs before showing a language from another window, keeping what was typed', () => {
  render(<App />)
  fireEvent.click(screen.getByText('Add expense'))
  const dialog = within(openDialog()!)
  fireEvent.change(dialog.getByLabelText('Description'), { target: { value: 'Dinner' } })
  fireEvent.change(dialog.getByLabelText('Amount'), { target: { value: '1,234.50' } })

  fromOtherWindow('es')
  expect(openDialog()).not.toBeNull()
  expect((dialog.getByLabelText('Description') as HTMLInputElement).value).toBe('Dinner')
  expect((dialog.getByLabelText('Amount') as HTMLInputElement).value).toBe('1,234.50')
  expect(document.documentElement.lang).toBe('en')
  expect(screen.getByRole('heading', { name: 'Groups' })).toBeTruthy()

  fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }))
  expect(openDialog()).toBeNull()
  expect(document.documentElement.lang).toBe('es')
  expect(screen.getByRole('heading', { name: 'Grupos' })).toBeTruthy()
})

it('shows a language from another window at once when no dialog is open', () => {
  render(<App />)
  fromOtherWindow('es')
  expect(document.documentElement.lang).toBe('es')
  expect(screen.getByRole('combobox', { name: 'Idioma' })).toHaveProperty('value', 'es')
})

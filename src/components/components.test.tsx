// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { dispatch } from '../state/store'
import { DateInput } from './DateInput'
import { Dialog } from './Dialog'
import { NumberInput } from './NumberInput'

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

function Harness({ kind }: { kind: 'number' | 'date' }) {
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState('')
  const onChange = (value: string, result: { ok: boolean; value?: unknown; error?: string }) => {
    setText(value)
    setParsed(result.ok ? String(result.value) : String(result.error))
  }
  return (
    <>
      {kind === 'number' ? (
        <NumberInput label="Amount" value={text} onChange={onChange} />
      ) : (
        <DateInput label="Date" value={text} onChange={onChange} />
      )}
      <output>{parsed}</output>
    </>
  )
}

const type = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } })

describe('NumberInput', () => {
  it('parses in the current language', () => {
    act(() => void dispatch({ type: 'set-language', language: 'en' }))
    render(<Harness kind="number" />)
    type('Amount', '1,234.56')
    expect(screen.getByRole('status').textContent).toBe('123456')
    act(() => void dispatch({ type: 'set-language', language: 'es' }))
    type('Amount', '1.234,56')
    expect(screen.getByRole('status').textContent).toBe('123456')
    type('Amount', '1,234.56')
    expect(screen.getByRole('status').textContent).toBe('invalid')
  })

  it('shows a translated, announced, linked error after leaving the field', () => {
    act(() => void dispatch({ type: 'set-language', language: 'es' }))
    render(<Harness kind="number" />)
    const input = screen.getByLabelText('Amount')
    type('Amount', '1,234')
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.blur(input)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toBe('Usa como máximo 2 decimales.')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(alert.id)
  })
})

describe('DateInput', () => {
  beforeEach(() => act(() => void dispatch({ type: 'set-language', language: 'es' })))

  it('reads day/month/year in Spanish and shows the format hint', () => {
    render(<Harness kind="date" />)
    expect(screen.getByText('dd/mm/aaaa')).toBeTruthy()
    type('Date', '07/02/2026')
    expect(screen.getByRole('status').textContent).toBe('2026-02-07')
  })

  it('reads month/day/year in English', () => {
    act(() => void dispatch({ type: 'set-language', language: 'en' }))
    render(<Harness kind="date" />)
    expect(screen.getByText('mm/dd/yyyy')).toBeTruthy()
    type('Date', '07/02/2026')
    expect(screen.getByRole('status').textContent).toBe('2026-07-02')
  })

  it('refuses an impossible date once the field loses focus', () => {
    render(<Harness kind="date" />)
    type('Date', '31/02/2026')
    fireEvent.blur(screen.getByLabelText('Date', { exact: false }))
    expect(screen.getByRole('alert').textContent).toBe('Escribe una fecha válida como dd/mm/aaaa.')
  })
})

function DialogHarness({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false)
  const [gone, setGone] = useState(false)
  return (
    <>
      {!gone && <button onClick={() => setOpen(true)}>Open</button>}
      <h2 id="fallback" tabIndex={-1}>
        Fallback
      </h2>
      <Dialog
        open={open}
        title="Delete it?"
        onClose={() => {
          onClose()
          setOpen(false)
        }}
        fallbackFocus={() => document.getElementById('fallback')}
      >
        <button onClick={() => setOpen(false)}>Cancel</button>
        <button
          onClick={() => {
            setGone(true)
            setOpen(false)
          }}
        >
          Delete
        </button>
      </Dialog>
    </>
  )
}

describe('Dialog', () => {
  it('opens modal, is labelled by its title, and returns focus to the opener', () => {
    render(<DialogHarness onClose={() => {}} />)
    const opener = screen.getByText('Open')
    opener.focus()
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog', { hidden: true }) as HTMLDialogElement
    expect(dialog.open).toBe(true)
    expect(dialog.getAttribute('aria-labelledby')).toBe(screen.getByText('Delete it?').id)
    screen.getByText('Cancel').focus()
    fireEvent.click(screen.getByText('Cancel'))
    expect(dialog.open).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('closes on Escape (the native cancel then close) and tells the caller', () => {
    const onClose = vi.fn()
    render(<DialogHarness onClose={onClose} />)
    fireEvent.click(screen.getByText('Open'))
    const dialog = screen.getByRole('dialog', { hidden: true }) as HTMLDialogElement
    act(() => dialog.close())
    expect(onClose).toHaveBeenCalled()
    expect(dialog.open).toBe(false)
  })

  it('sends focus to the fallback when the opener is gone', () => {
    render(<DialogHarness onClose={() => {}} />)
    const opener = screen.getByText('Open')
    opener.focus()
    fireEvent.click(opener)
    screen.getByText('Delete').focus()
    fireEvent.click(screen.getByText('Delete'))
    expect(document.activeElement).toBe(screen.getByText('Fallback'))
  })
})

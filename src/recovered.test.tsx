// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { NoticesContext } from './act'
import { RecoveredNotice } from './Backup'
import { Groups } from './Groups'
import { appStore, DATA_KEY, dispatch } from './state/store'

beforeAll(() => {
  // Before the store is first created, so it finds unreadable saved data.
  localStorage.setItem(DATA_KEY, '{"version": 1, broken')
})
afterEach(cleanup)

describe('unreadable saved data notice', () => {
  it('says the app started empty, downloads the kept text, and dismisses with focus kept', async () => {
    const announce = vi.fn()
    let saved: Blob | undefined
    URL.createObjectURL = (blob: Blob) => ((saved = blob), 'blob:x')
    URL.revokeObjectURL = () => {}
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(
      <NoticesContext.Provider value={{ act: dispatch, announce }}>
        <Groups />
        <RecoveredNotice />
      </NoticesContext.Provider>,
    )
    expect(appStore().getState().data.groups).toEqual([])
    expect(screen.getByText(/Your saved data could not be read, so Tab started empty/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Download the old data' }))
    expect(click).toHaveBeenCalledTimes(1)
    expect(await saved!.text()).toBe('{"version": 1, broken')
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^Saved as tab-unreadable-\d{4}-\d{2}-\d{2}\.json\.$/))

    act(() => fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })))
    expect(screen.queryByText(/could not be read/)).toBeNull()
    expect(appStore().getState().recovered).toBeUndefined()
    expect(document.activeElement?.id).toBe('groups-title')
    expect(appStore().getState().history).toEqual([])
  })
})

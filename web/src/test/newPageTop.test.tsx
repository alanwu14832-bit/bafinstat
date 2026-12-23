/**
 * A new page opens at its top (2026-12-22): from the second visit on, a tab or a link opened the next page as far down as
 * the one before it. Back keeps the place, and a change within a page moves nothing.
 */
import { act, cleanup, render } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useNewPageTop } from '../hooks/useNewPageTop'

let go: ReturnType<typeof useNavigate>
function Shell() { useNewPageTop(); go = useNavigate(); return null }
const scrollTo = vi.fn()
const at = (y: number) => Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
beforeEach(() => { scrollTo.mockClear(); vi.stubGlobal('scrollTo', scrollTo) })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); at(0) })

it('a link to another page starts at the top; back and changes within a page leave the place alone', () => {
  render(<MemoryRouter initialEntries={['/batting']}><Shell /></MemoryRouter>)
  at(2500)
  expect(scrollTo).not.toHaveBeenCalled()
  act(() => { void go('/batting?peek=甲') })
  act(() => { void go('/batting?sort=ops', { replace: true }) })
  expect(scrollTo).not.toHaveBeenCalled()
  act(() => { void go('/players?player=甲') })
  expect(scrollTo).toHaveBeenCalledTimes(1)
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
  // stepping to the next player stays where the reader is
  act(() => { void go('/players?player=乙') })
  expect(scrollTo).toHaveBeenCalledTimes(1)
  // back over the players to the table: the browser puts the reader where the table was left
  act(() => { void go(-2) })
  expect(scrollTo).toHaveBeenCalledTimes(1)
  // a page opened from the top of another one: nothing to do
  at(0)
  act(() => { void go('/games') })
  expect(scrollTo).toHaveBeenCalledTimes(1)
})

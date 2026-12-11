/** 比賽通知 (2026-12-11): the button on 即時比分 and what its sheet says on each kind of device. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { useDataStore } from '../store/data'
import { isIOS, keyBytes } from '../lib/push'

const invoke = vi.fn()
vi.mock('../data/supabase', async (orig) => ({ ...(await orig<typeof import('../data/supabase')>()), supabase: () => ({ functions: { invoke }, rpc: vi.fn() }) }))

const { PushButton } = await import('../components/ui/PushButton')
const cloud0 = useDataStore.getState().cloud
const ua = (v: string) => Object.defineProperty(navigator, 'userAgent', { value: v, configurable: true })

describe('比賽通知', () => {
  beforeEach(() => { useDataStore.setState({ cloud: { ...cloud0, configured: true } }); invoke.mockReset() })
  afterEach(() => { useDataStore.setState({ cloud: cloud0 }); ua('Mozilla/5.0 (X11; Linux x86_64)') })

  it('is hidden without Supabase', () => {
    useDataStore.setState({ cloud: { ...cloud0, configured: false } })
    const { container } = render(<PushButton />)
    expect(container.textContent).toBe('')
  })
  it('on an iPhone in Safari it says to add the site to the home screen first', () => {
    ua('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')
    render(<PushButton />)
    fireEvent.click(screen.getByRole('button', { name: '比賽通知' }))
    expect(screen.getByText(/加到主畫面，才收得到通知/)).toBeTruthy()
    expect(screen.getByText(/加入主畫面/)).toBeTruthy()
  })
  it('a browser without push says so', () => {
    render(<PushButton />)
    fireEvent.click(screen.getByRole('button', { name: '比賽通知' }))
    expect(screen.getByText(/這個瀏覽器收不到通知/)).toBeTruthy()
  })
  it('helpers: an iPad that calls itself a Mac is an iPad; keys decode', () => {
    expect(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
    expect(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false)
    expect(Array.from(keyBytes('AQID'))).toEqual([1, 2, 3])
  })
})

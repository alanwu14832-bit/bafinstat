/** 比賽通知 (2026-12-11): the button on 即時比分 and what its sheet says on each kind of device. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { useDataStore } from '../store/data'
import { isIOS, keyBytes } from '../lib/push'

const invoke = vi.fn()
vi.mock('../data/supabase', async (orig) => ({ ...(await orig<typeof import('../data/supabase')>()), supabase: () => ({ functions: { invoke }, rpc: vi.fn() }) }))

const { PushButton } = await import('../components/ui/PushButton')
const cloud0 = useDataStore.getState().cloud
const ua = (v: string) => Object.defineProperty(navigator, 'userAgent', { value: v, configurable: true })

const KEY = { data: { publicKey: 'AQID' }, error: null }
const status = (n: number, body: object) => ({ data: null, error: new FunctionsHttpError(new Response(JSON.stringify(body), { status: n })) })
/** a browser with push, whose permission question gets `answer` */
const withPush = (answer: string, now = 'default') => {
  const ask = vi.fn(async () => answer)
  vi.stubGlobal('Notification', { permission: now, requestPermission: ask })
  vi.stubGlobal('PushManager', class {})
  Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration: async () => undefined }, configurable: true })
  return ask
}
const openSheet = () => { render(<PushButton />); fireEvent.click(screen.getByRole('button', { name: '比賽通知' })) }

describe('比賽通知', () => {
  beforeEach(() => { useDataStore.setState({ cloud: { ...cloud0, configured: true } }); invoke.mockReset(); invoke.mockResolvedValue(KEY) })
  afterEach(() => { vi.unstubAllGlobals(); useDataStore.setState({ cloud: cloud0 }); ua('Mozilla/5.0 (X11; Linux x86_64)') })

  it('is hidden without Supabase', () => {
    useDataStore.setState({ cloud: { ...cloud0, configured: false } })
    const { container } = render(<PushButton />)
    expect(container.textContent).toBe('')
  })
  it('on an iPhone in Safari it says to add the site to the home screen first', async () => {
    ua('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')
    render(<PushButton />)
    fireEvent.click(screen.getByRole('button', { name: '比賽通知' }))
    expect(await screen.findByText(/加到主畫面，才收得到通知/)).toBeTruthy()
    expect(screen.getByText(/加入主畫面/)).toBeTruthy()
  })
  it('a browser without push says so', async () => {
    render(<PushButton />)
    fireEvent.click(screen.getByRole('button', { name: '比賽通知' }))
    expect(await screen.findByText(/這個瀏覽器收不到通知/)).toBeTruthy()
  })
  // 2026-12-22: an iPhone reader was walked through three steps before finding out, a parent was sent to Supabase
  it.each([['404', status(404, {})], ['503', status(503, { error: 'no_push_config' })]])('without a key (%s): 「通知還沒開放」 and nothing to do, on an iPhone too', async (_, answer) => {
    invoke.mockResolvedValue(answer)
    ua('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')
    openSheet()
    expect(await screen.findByText('通知還沒開放')).toBeTruthy()
    expect(screen.queryByText(/主畫面|Supabase/)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
  it('without a key a 管理者 reads what to do; a blocked device says nothing more', async () => {
    withPush('denied', 'denied')
    invoke.mockResolvedValue(status(503, { error: 'no_push_config' }))
    useDataStore.setState({ cloud: { ...cloud0, configured: true, authReady: true, user: { id: 'u' } as never, role: 'admin' } })
    openSheet()
    expect(await screen.findByText(/在 Supabase 放推播金鑰/)).toBeTruthy()
    expect(screen.queryByText(/被這台裝置擋住/)).toBeNull()
  })
  it('a lost connection is 沒有網路, not 還沒開放', async () => {
    invoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new TypeError('Failed to fetch')) })
    openSheet()
    expect(await screen.findByText('沒有網路')).toBeTruthy()
    expect(screen.queryByText(/還沒開放/)).toBeNull()
  })
  it('the permission question closed without an answer can be asked again; a refusal explains the settings', async () => {
    const ask = withPush('default')
    openSheet()
    fireEvent.click(await screen.findByRole('button', { name: '開啟通知' }))
    expect(await screen.findByText('還沒允許通知，再按一次。')).toBeTruthy()
    expect(screen.queryByText(/被這台裝置擋住/)).toBeNull()
    ask.mockResolvedValue('denied')
    fireEvent.click(screen.getByRole('button', { name: '開啟通知' }))
    expect(await screen.findByText(/被這台裝置擋住/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: '開啟通知' })).toBeNull()
  })
  it('helpers: an iPad that calls itself a Mac is an iPad; keys decode', () => {
    expect(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true)
    expect(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false)
    expect(Array.from(keyBytes('AQID'))).toEqual([1, 2, 3])
  })
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keepBarsSteady, shiftOf } from './steadyBars'

describe('shiftOf: iOS still counting a closed keyboard', () => {
  const iphone = 812
  it('is how far the page was moved about while the window is taken for shorter with nobody typing', () => {
    // (the user's screenshot: 402 × 874 points, the tabs 334 too high)
    expect(shiftOf({ height: 478, offsetTop: 334, scale: 1 }, iphone, false)).toBe(334)
    expect(shiftOf({ height: 788, offsetTop: 24, scale: 1 }, iphone, false)).toBe(24)
  })
  it('is nothing on a whole window, while somebody types, zoomed in, or in the bounce past the end of the page', () => {
    expect(shiftOf({ height: 812, offsetTop: 0, scale: 1 }, iphone, false)).toBe(0)
    expect(shiftOf({ height: 478, offsetTop: 200, scale: 1 }, iphone, true)).toBe(0)
    expect(shiftOf({ height: 406, offsetTop: 120, scale: 2 }, iphone, false)).toBe(0)
    expect(shiftOf({ height: 812, offsetTop: 40, scale: 1 }, iphone, false)).toBe(0)
    expect(shiftOf({ height: 478, offsetTop: 0, scale: 1 }, iphone, false)).toBe(0)
  })
})

describe('keepBarsSteady', () => {
  const root = document.documentElement
  let vv: EventTarget & { height: number; offsetTop: number; scale: number }, stop = () => undefined as void
  const settle = async () => { await vi.advanceTimersByTimeAsync(40) }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
    vv = Object.assign(new EventTarget(), { height: 812, offsetTop: 0, scale: 1 })
    vi.stubGlobal('visualViewport', vv); vi.stubGlobal('innerHeight', 812); vi.stubGlobal('scrollBy', vi.fn())
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('coarse') }))
  })
  afterEach(() => { stop(); vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = '' })

  it('puts the bars back as the page is scrolled, and leaves them alone once iOS sees the whole window again', async () => {
    stop = keepBarsSteady(); await settle()
    expect(root.dataset.shifted).toBeUndefined()
    Object.assign(vv, { height: 478, offsetTop: 334 }); vv.dispatchEvent(new Event('scroll')); await settle()
    expect(root.style.getPropertyValue('--shift')).toBe('334px'); expect(root.dataset.shifted).toBe('')
    vv.offsetTop = 120; vv.dispatchEvent(new Event('scroll')); await settle()
    expect(root.style.getPropertyValue('--shift')).toBe('120px')
    Object.assign(vv, { height: 812, offsetTop: 0 }); vv.dispatchEvent(new Event('resize')); await settle()
    expect(root.style.getPropertyValue('--shift')).toBe(''); expect(root.dataset.shifted).toBeUndefined()
  })
  it('keeps still while somebody types, then asks iOS to look again and helps if it does not', async () => {
    document.body.innerHTML = '<input id="q"><a href="#x" id="a">即時</a>'
    stop = keepBarsSteady()
    const q = document.getElementById('q') as HTMLInputElement
    q.focus(); Object.assign(vv, { height: 478, offsetTop: 200 }); vv.dispatchEvent(new Event('resize')); await settle()
    expect(root.dataset.shifted).toBeUndefined()
    // a link pressed while typing: the field lets go before its page goes away
    document.getElementById('a')!.click()
    expect(document.activeElement).toBe(document.body)
    await vi.advanceTimersByTimeAsync(500)
    expect(window.scrollBy).toHaveBeenCalledTimes(2)
    expect(root.style.getPropertyValue('--shift')).toBe('200px')
  })
  it('does nothing with a mouse', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    stop = keepBarsSteady(); Object.assign(vv, { height: 478, offsetTop: 334 }); vv.dispatchEvent(new Event('scroll')); await settle()
    expect(root.dataset.shifted).toBeUndefined()
  })
})

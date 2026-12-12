import { describe, expect, it } from 'vitest'
import { cleanMessage, isNoise } from './siteErrors'

describe('網站錯誤次數: what is sent about an error', () => {
  it('keeps the first line of the message, without links, emails or long numbers', () => {
    expect(cleanMessage(new TypeError("Cannot read properties of undefined (reading 'inning')\n    at Live (https://x.app/assets/a.js:1:2)"))).toBe("TypeError: Cannot read properties of undefined (reading 'inning')")
    expect(cleanMessage('Failed to load https://bafinstat.vercel.app/assets/Live-Ab12.js for a@b.com')).toBe('Failed to load <url> for <email>')
    expect(cleanMessage('game 20261122 row 12345 failed')).toBe('game # row # failed')
    expect(cleanMessage('x'.repeat(300))).toHaveLength(160)
    expect(cleanMessage({ toString() { throw new Error('no') } })).toBe('')
  })
  it('leaves out what says nothing about the site', () => {
    expect(isNoise('Script error.')).toBe(true)
    expect(isNoise('ResizeObserver loop completed with undelivered notifications.')).toBe(true)
    expect(isNoise('TypeError: Failed to fetch')).toBe(true)
    expect(isNoise('TypeError: Load failed')).toBe(true)
    expect(isNoise('TypeError: x is undefined', 'chrome-extension://abc/content.js')).toBe(true)
    expect(isNoise('TypeError: Failed to fetch dynamically imported module: <url>')).toBe(false)
    expect(isNoise("TypeError: Cannot read properties of undefined (reading 'inning')")).toBe(false)
  })
})

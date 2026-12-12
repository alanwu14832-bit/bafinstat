import { describe, expect, it } from 'vitest'
import { viewKey } from './pageViews'

describe('viewKey: the page name a view is counted under', () => {
  it('keeps a page as its address, without the query', () => {
    expect(viewKey('/')).toBe('/')
    expect(viewKey('/batting')).toBe('/batting')
    expect(viewKey('/pitching/rest/')).toBe('/pitching/rest')
    expect(viewKey('/Players')).toBe('/players')
    expect(viewKey('/players?p=王小明')).toBe('/players')
  })
  it('never sends which game or which id', () => {
    expect(viewKey('/games/2026-11-22-ntu')).toBe('/games/:id')
    expect(viewKey('/games/abc')).toBe('/games/:id')
    expect(viewKey('/guide/cheatsheet')).toBe('/guide/cheatsheet')
    expect(viewKey('/x/20261122')).toBe('/x/:id')
  })
  it('drops an address it cannot name safely', () => {
    expect(viewKey('/王小明')).toBeNull()
    expect(viewKey('/%E7%8E%8B')).toBeNull()
    expect(viewKey('/' + Array(20).fill('abcd').join('/'))).toBeNull()
  })
})

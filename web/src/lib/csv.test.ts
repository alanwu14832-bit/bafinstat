import { describe, expect, it, vi } from 'vitest'
import { downloadCsv, safeCell } from './csv'

describe('CSV cells a spreadsheet would run as formulas', () => {
  it('text starting with = + - @ gets a leading apostrophe', () => {
    for (const s of ['=1+1', '=HYPERLINK("http://x","點我")', '+cmd', '-2+3', '@SUM(A1)', '\t=1']) expect(safeCell(s)).toBe(`'${s}`)
  })
  it('numbers, rates, percentages and ordinary text stay as they are', () => {
    for (const s of ['-0.512', '+3', '.312', '-.5', '12%', '1e-3', '-', '王小明', '3-2', '2026-10-01', '']) expect(safeCell(s)).toBe(s)
  })
})

it('a negative number shown with a real minus is written with a hyphen, so a spreadsheet reads a number', () => {
  let written = ''
  vi.stubGlobal('Blob', class { constructor(parts: string[]) { written = parts.join('') } })
  vi.stubGlobal('URL', { createObjectURL: () => '#', revokeObjectURL: () => {} })
  const col = (key: string, format?: (v: unknown) => string) => ({ key, header: key, ...(format ? { format } : {}) }) as never
  downloadCsv('x.csv', [col('name'), col('wpa', (v) => ((v as number) < 0 ? `\u2212${Math.abs(v as number).toFixed(2)}` : `+${(v as number).toFixed(2)}`)), col('note')],
    [{ name: '甲', wpa: -0.2, note: '\u2212' }, { name: '乙', wpa: 0.44, note: '3\u22122' }] as never[], ['t'])
  vi.unstubAllGlobals()
  const lines = written.split('\r\n')
  expect(lines.slice(-2)).toEqual(['甲,-0.20,\u2212', '乙,+0.44,3\u22122'])
})

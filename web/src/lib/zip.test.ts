import { describe, expect, it } from 'vitest'
import { crc32, zipFiles } from './zip'

describe('一鍵全隊的壓縮檔', () => {
  it('the checksum zip programs expect', () => {
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686)
    expect(crc32(new Uint8Array())).toBe(0)
  })
  it('a zip: each file kept as it is, the directory at the end, names in UTF-8 and never twice the same', () => {
    const a = new TextEncoder().encode('AAA'), b = new TextEncoder().encode('BB')
    const z = zipFiles([{ name: '限動_王小明.png', data: a }, { name: '限動_王小明.png', data: b }])
    const v = new DataView(z.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    expect(v.getUint16(6, true) & 0x0800).toBe(0x0800)          // UTF-8 names
    const end = z.length - 22
    expect(v.getUint32(end, true)).toBe(0x06054b50)
    expect(v.getUint16(end + 10, true)).toBe(2)
    const text = new TextDecoder().decode(z)
    expect(text).toContain('限動_王小明.png'); expect(text).toContain('限動_王小明(2).png')
    expect(text).toContain('AAA'); expect(text).toContain('BB')
  })
})

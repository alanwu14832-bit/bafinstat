/**
 * A .zip of files kept as they are (no compression: PNG / JPG are compressed already), so 一鍵全隊 hands over one file
 * instead of a dozen downloads the browser would stop. File names in UTF-8 (the 中文 names open right on phones and PCs).
 */
let table: Uint32Array | null = null
export function crc32(data: Uint8Array): number {
  if (!table) { table = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0 } }
  let c = 0xffffffff
  for (let i = 0; i < data.length; i++) c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
/** The zip's bytes. Names repeated get 「(2)」 before the extension. */
export function zipFiles(files: Array<{ name: string; data: Uint8Array }>, when = new Date()): Uint8Array {
  const enc = new TextEncoder()
  const time = ((when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1)) & 0xffff
  const date = (((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()) & 0xffff
  const seen = new Map<string, number>()
  const parts: Uint8Array[] = [], central: Uint8Array[] = []
  let offset = 0
  for (const f of files) {
    let name = f.name
    const k = (seen.get(name) ?? 0) + 1; seen.set(f.name, k)
    if (k > 1) name = name.replace(/(\.[^.]*)?$/, (ext) => `(${k})${ext}`)
    const nb = enc.encode(name), crc = crc32(f.data), size = f.data.length
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true); local.setUint16(8, 0, true)
    local.setUint16(10, time, true); local.setUint16(12, date, true); local.setUint32(14, crc, true); local.setUint32(18, size, true); local.setUint32(22, size, true)
    local.setUint16(26, nb.length, true); local.setUint16(28, 0, true)
    parts.push(new Uint8Array(local.buffer), nb, f.data)
    const cen = new DataView(new ArrayBuffer(46))
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true)
    cen.setUint16(12, time, true); cen.setUint16(14, date, true); cen.setUint32(16, crc, true); cen.setUint32(20, size, true); cen.setUint32(24, size, true)
    cen.setUint16(28, nb.length, true); cen.setUint32(42, offset, true)
    central.push(new Uint8Array(cen.buffer), nb)
    offset += 30 + nb.length + size
  }
  const cenSize = central.reduce((a, b) => a + b.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true)
  end.setUint32(12, cenSize, true); end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0))
  let at = 0
  for (const p of all) { out.set(p, at); at += p.length }
  return out
}

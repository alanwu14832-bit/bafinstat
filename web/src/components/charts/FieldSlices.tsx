/**
 * 球場扇形圖 (賽前近況's field, shared since 2026-12-02 so every 落點 chart reads the same — the user's ask): five outfield
 * slices, four infield, the mound (投捕); each slice coloured by its count in five steps of the team colour, the figure and
 * the name in it. Chinese follows 宋／黑 (`.figure-body`).
 */
import { FIELD_ZONES, type FieldZone } from '../../data/pregame'

/** the slices on a 200 × 150 field (home plate at 100,150) and where each count and name goes */
export const ZONE_PATH: Record<FieldZone, string> = {
  LF: 'M44.2 92.6 L3.8 51.1 A138 138 0 0 1 35.6 27.9 L62.7 79.2 A80 80 0 0 0 44.2 92.6 Z',
  LCF: 'M64.7 78.2 L39.1 26.2 A138 138 0 0 1 76.5 14.0 L86.4 71.2 A80 80 0 0 0 64.7 78.2 Z',
  CF: 'M88.6 70.8 L80.3 13.4 A138 138 0 0 1 119.7 13.4 L111.4 70.8 A80 80 0 0 0 88.6 70.8 Z',
  RCF: 'M113.6 71.2 L123.5 14.0 A138 138 0 0 1 160.9 26.2 L135.3 78.2 A80 80 0 0 0 113.6 71.2 Z',
  RF: 'M137.3 79.2 L164.4 27.9 A138 138 0 0 1 196.2 51.1 L155.8 92.6 A80 80 0 0 0 137.3 79.2 Z',
  '3B': 'M100 150 L47.2 95.3 A76 76 0 0 1 69.7 80.3 Z',
  SS: 'M100 150 L72.1 79.3 A76 76 0 0 1 98.7 74.0 Z',
  '2B': 'M100 150 L101.3 74.0 A76 76 0 0 1 127.9 79.3 Z',
  '1B': 'M100 150 L130.3 80.3 A76 76 0 0 1 152.8 95.3 Z',
  P: '',
}
/** `name` is what screen readers and the hover say; `code` is the short label drawn on the field (英文簡寫, the user's pick 2026-12-02) */
export const ZONE_AT: Record<FieldZone, { x: number; y: number; name: string; code: string }> = {
  LF: { x: 35, y: 65, name: '左外野', code: 'LF' }, LCF: { x: 66, y: 50, name: '左中', code: 'LC' }, CF: { x: 100, y: 44, name: '中外野', code: 'CF' }, RCF: { x: 134, y: 50, name: '右中', code: 'RC' }, RF: { x: 165, y: 65, name: '右外野', code: 'RF' },
  '3B': { x: 71, y: 106, name: '三壘', code: '3B' }, SS: { x: 89, y: 98, name: '游擊', code: 'SS' }, '2B': { x: 111, y: 98, name: '二壘', code: '2B' }, '1B': { x: 129, y: 106, name: '一壘', code: '1B' }, P: { x: 100, y: 130, name: '投捕', code: 'P' },
}

/** One more of a count, darker: five steps of the team colour, an empty slice the plain surface. */
export const STEPS = ['--seq-150', '--seq-300', '--seq-450', '--seq-600', '--seq-700']
export const step = (n: number, max: number) => (n <= 0 || max <= 0 ? -1 : Math.min(STEPS.length - 1, Math.ceil((n / max) * STEPS.length) - 1))
export const fillOf = (n: number, max: number) => { const i = step(n, max); return i < 0 ? 'var(--surface-2)' : `var(${STEPS[i]})` }
export const inkOf = (n: number, max: number) => (step(n, max) >= 3 ? 'var(--accent-ink)' : 'var(--ink)')

/** A slice's share of all the balls as a whole percent; a slice with a ball that rounds to 0 reads <1. */
export function pctOf(n: number, total: number): string {
  if (n <= 0 || total <= 0) return '0'
  const p = Math.round((n / total) * 100)
  return p === 0 ? '<1' : String(p)
}

/**
 * `zones`: the count in each slice (one figure a slice: two would not fit the infield). `pct` (2026-12-04, the user's ask: a
 * switch between 百分比 and 數字) writes each slice's share of the balls instead; the colours stay by count, the hover gives both.
 */
export function FieldSlices({ zones, label, unit = '球', pct = false }: { zones: Record<FieldZone, number>; label: string; unit?: string; pct?: boolean }) {
  const max = Math.max(0, ...FIELD_ZONES.map((z) => zones[z]))
  const total = FIELD_ZONES.reduce((a, z) => a + zones[z], 0)
  const text = (z: FieldZone) => (pct ? `${pctOf(zones[z], total)}%` : String(zones[z]))
  const hover = (z: FieldZone) => (pct ? `${text(z)}（${zones[z]} ${unit}）` : `${zones[z]} ${unit}`)
  const words = FIELD_ZONES.filter((z) => zones[z] > 0).sort((a, b) => zones[b] - zones[a]).map((z) => `${ZONE_AT[z].name} ${text(z)}`).join('、')
  return (
    <svg role="img" aria-label={`${label}：${words || '沒有記到落點'}`} viewBox="0 6 200 150" className="w-full h-auto block figure-body">
      {FIELD_ZONES.filter((z) => z !== 'P').map((z) => <path key={z} d={ZONE_PATH[z]} fill={fillOf(zones[z], max)} stroke="var(--surface)" strokeWidth="1.2"><title>{`${ZONE_AT[z].name}：${hover(z)}`}</title></path>)}
      <circle cx="100" cy="130" r="8" fill={fillOf(zones.P, max)} stroke="var(--surface)" strokeWidth="1.2"><title>{`投捕：${hover('P')}`}</title></circle>
      <g fontWeight="700" textAnchor="middle" pointerEvents="none">
        {FIELD_ZONES.map((z) => {
          const n = zones[z], at = ZONE_AT[z], infield = ['3B', 'SS', '2B', '1B', 'P'].includes(z)
          const size = z === 'P' ? 8 : infield ? 11 : 13
          return <text key={z} x={at.x} y={z === 'P' ? at.y + 2.5 : at.y} fontSize={size} fill={n ? inkOf(n, max) : 'var(--muted)'}>{pct ? <>{pctOf(n, total)}<tspan fontSize={size * 0.62}>%</tspan></> : n}</text>
        })}
      </g>
      <g fontSize="6.2" textAnchor="middle" pointerEvents="none">
        {FIELD_ZONES.filter((z) => z !== 'P').map((z) => { const at = ZONE_AT[z]; return <text key={z} x={at.x} y={at.y + 8} fill={zones[z] && step(zones[z], max) >= 3 ? 'var(--accent-ink)' : 'var(--ink-2)'}>{at.code}</text> })}
      </g>
    </svg>
  )
}

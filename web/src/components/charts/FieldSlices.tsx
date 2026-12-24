/**
 * 球場扇形圖: every 落點 chart of the site draws this one field (the user's ask, 2026-12-02), redrawn 2026-12-24: the same fan as on
 * the live board — five outfield slices, four infield, the mound and the plate as one — with the figure and the slice's code as
 * real text over it, so they keep the site's type sizes at any width. Coloured in our colour, deeper for more.
 */
import { FIELD_ZONES, type FieldZone } from '../../data/pregame'
import { cx } from '../../lib/format'

/** the field on a 400 × 300 drawing, home plate at (200, 292); angles from straight away centre, clockwise */
export const polar = (r: number, deg: number): [number, number] => { const a = (deg * Math.PI) / 180; return [200 + r * Math.sin(a), 292 - r * Math.cos(a)] }
const p2 = (r: number, deg: number) => polar(r, deg).map((v) => v.toFixed(1)).join(' ')
export function wedge(r0: number, r1: number, a0: number, a1: number): string {
  const inner = r0 ? `L${p2(r0, a1)}A${r0} ${r0} 0 0 0 ${p2(r0, a0)}Z` : 'Z'
  return `M${p2(r0, a0)}L${p2(r1, a0)}A${r1} ${r1} 0 0 1 ${p2(r1, a1)}${inner}`
}
const OUT: FieldZone[] = ['LF', 'LCF', 'CF', 'RCF', 'RF'], IN: FieldZone[] = ['3B', 'SS', '2B', '1B']
const SHAPES = {} as Record<FieldZone, { d: string; x: number; y: number }>
OUT.forEach((z, i) => { const a = -45 + i * 18, [x, y] = polar(221, a + 9); SHAPES[z] = { d: wedge(166, 276, a, a + 18), x, y } })
IN.forEach((z, i) => { const a = -45 + i * 22.5, [x, y] = polar(118, a + 11.25); SHAPES[z] = { d: wedge(76, 161, a, a + 22.5), x, y } })
SHAPES.P = { d: wedge(0, 71, -45, 45), x: 200, y: 250 }

/** `name` is what screen readers and the hover say; `code` is the short label drawn on the field (英文簡寫, the user's pick 2026-12-02) */
export const ZONE_AT: Record<FieldZone, { name: string; code: string }> = {
  LF: { name: '左外野', code: 'LF' }, LCF: { name: '左中', code: 'LC' }, CF: { name: '中外野', code: 'CF' }, RCF: { name: '右中', code: 'RC' }, RF: { name: '右外野', code: 'RF' },
  '3B': { name: '三壘', code: '3B' }, SS: { name: '游擊', code: 'SS' }, '2B': { name: '二壘', code: '2B' }, '1B': { name: '一壘', code: '1B' }, P: { name: '投捕', code: 'P・C' },
}

/** How deep a slice is painted: 0 for none, else one of five steps, all of our colour at the field's highest count. Steps, not every
 *  shade between: these are the depths at which the small figures read (4.5:1) in all three team colours, light and dark. */
export const DEPTHS = [0.32, 0.48, 0.7, 0.85, 1]
/** …and the opponents' field in greys (賽前近況: where THEIR batters put the ball), five steps toward the page's ink. */
export const DEPTHS_THEIRS = [0.14, 0.26, 0.38, 0.64, 0.82]
/** Whose balls they are: ours in the team's colour, theirs grey, as on every chart of these pages. */
export type FieldTone = 'ours' | 'theirs'
const steps = (tone: FieldTone) => (tone === 'theirs' ? DEPTHS_THEIRS : DEPTHS)
export const depthOf = (n: number, max: number, tone: FieldTone = 'ours') => (n <= 0 || max <= 0 ? 0 : steps(tone)[Math.round(Math.min(1, n / max) * (DEPTHS.length - 1))])
const paint = (depth: number, some = false, tone: FieldTone = 'ours') => (depth > 0 ? `color-mix(in srgb, var(${tone === 'theirs' ? '--ink' : '--ours'}) ${Math.round(depth * 100)}%, var(--surface))` : some ? 'color-mix(in srgb, var(--ours) 14%, var(--surface))' : 'var(--surface-2)')
/** what is written on it: the page's ink on the pale steps, our colour's own on the last; the two between go by the theme (--ours-mid-ink).
 *  On the greys the page's ink, and the card's own colour on the two deep ones. */
export const inkAt = (depth: number, tone: FieldTone = 'ours') => (tone === 'theirs' ? (depth > 0.5 ? 'var(--surface)' : 'var(--ink)') : depth > 0.9 ? 'var(--ours-ink)' : depth > 0.5 ? 'var(--ours-mid-ink)' : 'var(--ink)')
export const fillOf = (n: number, max: number, tone: FieldTone = 'ours') => paint(depthOf(n, max, tone), false, tone)
export const inkOf = (n: number, max: number, tone: FieldTone = 'ours') => inkAt(depthOf(n, max, tone), tone)

/** A slice's share of all the balls as a whole percent; a slice with a ball that rounds to 0 reads <1. */
export function pctOf(n: number, total: number): string {
  if (n <= 0 || total <= 0) return '0'
  const p = Math.round((n / total) * 100)
  return p === 0 ? '<1' : String(p)
}

const INFIELD: FieldZone[] = ['3B', 'SS', '2B', '1B']
/** The infield's slices are narrow: from this many characters on, 安打 stands over 球數 there, or it runs into the next slice's. */
export const stackAt = (longest: number, small: boolean): 'always' | 'narrow' | 'no' => (longest > (small ? 4 : 5) ? 'always' : !small && longest === 5 ? 'narrow' : 'no')

/**
 * `zones`: the balls in each slice. `hits` (2026-12-24): the hits among them; each slice then reads 安打／球數 and is coloured by its
 * hits. `pct` (2026-12-04, the user's ask: a switch between 百分比 and 數字) writes each slice's share of the balls instead.
 * `small`: a field no wider than a card's corner (球員快看). `tone`: whose balls they are.
 */
export function FieldSlices({ zones, hits, label, unit = '球', pct = false, small = false, tone = 'ours', className }: { zones: Record<FieldZone, number>; hits?: Record<FieldZone, number>; label: string; unit?: string; pct?: boolean; small?: boolean; tone?: FieldTone; className?: string }) {
  const by = hits && !pct ? hits : zones
  const max = Math.max(0, ...FIELD_ZONES.map((z) => by[z]))
  const total = FIELD_ZONES.reduce((a, z) => a + zones[z], 0)
  const text = (z: FieldZone) => (pct ? `${pctOf(zones[z], total)}%` : hits ? `${hits[z]}/${zones[z]}` : String(zones[z]))
  const hover = (z: FieldZone) => (pct ? `${text(z)}（${zones[z]} ${unit}）` : hits ? `${zones[z]} ${unit}，${hits[z]} 安打` : `${zones[z]} ${unit}`)
  const words = FIELD_ZONES.filter((z) => zones[z] > 0).sort((a, b) => by[b] - by[a] || zones[b] - zones[a]).map((z) => `${ZONE_AT[z].name} ${text(z)}`).join('、')
  const stack = hits && !pct ? stackAt(Math.max(...INFIELD.map((z) => text(z).length)), small) : 'no'
  return (
    <div role="img" aria-label={`${label}：${words || '沒有記到落點'}`} className={cx('@container/field relative w-full aspect-[4/3]', className)}>
      <svg aria-hidden viewBox="0 0 400 300" className="absolute inset-0 size-full block">
        {FIELD_ZONES.map((z) => <path key={z} data-zone={z} d={SHAPES[z].d} fill={paint(depthOf(by[z], max, tone), zones[z] > 0, tone)} stroke="var(--surface)" strokeWidth="3"><title>{`${ZONE_AT[z].name}：${hover(z)}`}</title></path>)}
      </svg>
      {FIELD_ZONES.map((z) => {
        const { x, y } = SHAPES[z], over = stack !== 'no' && INFIELD.includes(z) && cx('flex flex-col items-center gap-px', stack === 'narrow' && '@sm/field:block')
        return (
          <span key={z} aria-hidden className={cx('pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center figure leading-none whitespace-nowrap', !small && 'gap-[3px] @sm/field:gap-[5px]')} style={{ left: `${x / 4}%`, top: `${y / 3}%`, color: inkAt(depthOf(by[z], max, tone), tone) }}>
            <span className={cx('font-bold', small ? 'text-[14px]' : 'text-[20px] @sm/field:text-[28px]', over)}>
              {pct ? pctOf(zones[z], total) : by[z]}
              {(pct || hits) && <span className={cx('font-semibold', small ? 'text-[12px]' : 'text-[14px] @sm/field:text-[17px]')}>{pct ? '%' : `/${zones[z]}`}</span>}
            </span>
            {!small && <span className="font-semibold text-[12px] @sm/field:text-[14px]">{ZONE_AT[z].code}</span>}
          </span>
        )
      })}
    </div>
  )
}

/**
 * Where a ball in play went, on a small field (MLB Gameday's hit location, drawn from what the recorder notes: the 落點
 * code, the 軌跡 and the 強度 — no coordinates or exit speed). The 文字轉播 shows it when a plate appearance is opened
 * (2026-11-28, the 即時比分 redesign D).
 */
import { WHERE } from '../../data/gameText'
import { trajWord } from '../../data/broadcast'

/** Each 落點 code's spot on the board's own field (200 × 184, home at 100,168): the fielder's place, or the middle of a gap. */
const SPOT: Record<number, [number, number]> = {
  7: [42, 62], 78: [66, 42], 8: [100, 36], 89: [134, 42], 9: [158, 62], 5: [60, 112], 56: [66, 98], 6: [80, 84], 46: [100, 80], 4: [120, 84], 34: [134, 98], 3: [140, 112], 1: [100, 120], 2: [98, 152],
}
const HOME: [number, number] = [100, 168]
const QUALITY_WORD: Record<string, string> = { 強: '強勁', 中: '普通', 弱: '軟弱' }

/** 「游擊方向（6）」「左中間」 */
export const placeWord = (loc?: number): string => (loc && WHERE[loc] ? `${WHERE[loc]}${loc < 10 ? `（${loc}）` : ''}` : '')

/** The path from home to the spot: straight for a grounder or a liner, an arc for a fly ball or a pop-up. */
function track(traj: string | undefined, [x, y]: [number, number]): string {
  const [hx, hy] = HOME
  if (traj === 'F' || traj === 'P') {
    // lift the control point toward the sky, more for a pop-up over a short way
    const mx = (hx + x) / 2, my = (hy + y) / 2
    return `M${hx} ${hy} Q${mx + (x < hx ? -10 : 10)} ${my - (traj === 'P' ? 40 : 26)} ${x} ${y}`
  }
  return `M${hx} ${hy} L${x} ${y}`
}

export function BattedBall({ loc, traj, quality, className }: { loc?: number; traj?: string; quality?: string; className?: string }) {
  const spot = loc ? SPOT[loc] : undefined
  const where = placeWord(loc)
  const how = trajWord(traj)
  const label = ['擊球', where && `方向 ${where}`, how, quality && QUALITY_WORD[quality] ? `強度 ${QUALITY_WORD[quality]}` : ''].filter(Boolean).join('，')
  return (
    <div className={className ?? 'flex items-end gap-3'}>
      <svg role="img" aria-label={label} viewBox="0 0 200 184" width="104" height="96" className="shrink-0 block overflow-visible">
        <path d="M100 168L8 76Q100 -36 192 76Z" fill="var(--surface-2)" stroke="#b9b9c0" strokeWidth="2" strokeLinejoin="round" />
        <path d="M100 168L150 118L100 68L50 118Z" fill="none" stroke="#b9b9c0" strokeWidth="2.4" />
        {spot && (
          <>
            <path d={track(traj, spot)} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" strokeDasharray="4 7" />
            <circle cx={spot[0]} cy={spot[1]} r="9" fill="var(--ours)" />
          </>
        )}
      </svg>
      {quality && QUALITY_WORD[quality] && <span aria-hidden className="text-[14px] leading-[1.4] font-medium text-ink-2">{QUALITY_WORD[quality]}</span>}
    </div>
  )
}

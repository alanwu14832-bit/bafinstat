import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/format'
import { f3 } from '../../lib/fmt'
import type { BattingLine, PitchingLine } from '../../data/stats'
import { Lead, Seams } from './Lead'
import { Plate } from './Plate'

/** the other side's slugging against us, from our pitching line (its total bases over its at-bats) */
export const oppSlg = (p: PitchingLine): number | null => (p.ab ? (p.h + p.h2 + 2 * p.h3 + 3 * p.hr) / p.ab : null)

const Side = ({ label, value, dim, to, className }: { label: string; value: ReactNode; dim?: boolean; to?: string; className?: string }) => {
  const inner = (
    <>
      <span className={cx('block font-display font-bold text-[14px] @2xl/lead:text-[20px] mb-2 @2xl/lead:mb-3', dim && 'text-[var(--board-soft)]')}>{label}</span>
      <Plate tone={dim ? 'dim' : 'ink'} className="flex! w-full h-[112px] @2xl/lead:h-[132px] @5xl/lead:h-[190px] @5xl/lead:rounded-[8px] text-[60px] min-[380px]:text-[88px] @5xl/lead:text-[136px]">{value}</Plate>
    </>
  )
  const cls = cx('min-w-0 @2xl/lead:w-[232px] @5xl/lead:w-[348px]', className)
  return to ? <Link to={to} className={cx('block', cls)}>{inner}</Link> : <div className={cls}>{inner}</div>
}

/**
 * 打擊的開場 (2026-12-24): the two batting averages stand where a board has the two scores — ours, and what the other side hits off
 * us —, 上壘率, 長打率 and OPS of both between them. Our figures lead to the table sorted by that number.
 */
export function AverageLead({ title, us, them }: { title: string; us: BattingLine; them: PitchingLine }) {
  const slg = oppSlg(them), ops = them.oppObp !== null && slg !== null ? them.oppObp + slg : null
  const rows = [{ key: 'obp', label: '上壘率', a: us.obp, b: them.oppObp }, { key: 'slg', label: '長打率', a: us.slg, b: slg }, { key: 'ops', label: 'OPS', a: us.ops, b: ops }]
  return (
    <Lead title={title} bodyClassName="pt-[18px] pb-5 @2xl/lead:pt-[30px] @2xl/lead:pb-[34px] grid grid-cols-2 gap-x-2.5 gap-y-3 @2xl/lead:flex @2xl/lead:items-end @2xl/lead:justify-between"
      art={<><Seams className="top-0 hidden @5xl/lead:block" /><Seams w={820} h={234} half={128} r={560} gap={18} className="top-0 hidden @2xl/lead:block @5xl/lead:hidden" /><Seams w={390} h={180} half={73} r={460} gap={17} opacity={0.2} className="top-[158px] @2xl/lead:hidden" /></>}>
      <Side label="我隊打擊率" value={f3(us.avg)} to="?view=basic&sort=avg#stats" className="@2xl/lead:order-1" />
      <Side label="對手打擊率" value={f3(them.oppAvg)} dim className="text-right @2xl/lead:order-3" />
      <ul className="col-span-2 min-w-0 @2xl/lead:order-2 @2xl/lead:w-[200px] @5xl/lead:w-[320px] @5xl/lead:pb-1" aria-label="我隊和對手">
        {rows.map((r, i) => (
          <li key={r.key} className={cx(i > 0 && 'border-t border-[var(--board-line)]')}>
            <Link to={`?view=basic&sort=${r.key}#stats`} aria-label={`${r.label}：我隊 ${f3(r.a)}，對手 ${f3(r.b)}`} className="figure flex items-center h-[46px] @5xl/lead:h-[62px] font-bold text-[28px] @5xl/lead:text-[40px] leading-none">
              <span className="flex-1">{f3(r.a)}</span>
              <span className="text-[14px] font-medium text-[var(--board-soft)]" style={{ fontFamily: 'var(--font-body)' }}>{r.label}</span>
              <span className="flex-1 text-right text-[var(--board-dim)]">{f3(r.b)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Lead>
  )
}

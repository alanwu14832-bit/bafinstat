import type { ReactNode } from 'react'
import { ArrowLeftRight, ArrowRight, ChevronDown, Flag } from 'lucide-react'
import { cx } from '../../lib/format'
import { itemText, type FeedItem, type Score2 } from '../../data/broadcast'

/**
 * One play in a list (2026-12-24, the art direction): the mark, who and what he did in the board's short words, who came home on it, and
 * the score after it with the side that scored in ink. The 文字轉播 and 得分經過 are both made of it. The whole sentence is what a
 * screen reader hears.
 */
export function PlayRow({ mark, it, weTop, brief, right, open, onToggle, children }: { mark: ReactNode; it: FeedItem; /** we bat in the top halves */ weTop: boolean; /** 得分經過: of the plays between the pitches only the runs */ brief?: boolean; /** in place of the score */ right?: ReactNode; open?: boolean; onToggle?: () => void; children?: ReactNode }) {
  const w = shortOf(it), score = 'score' in it ? it.score : undefined, under = [it.kind === 'pa' && (brief ? it.earlier : it.between), w.back].filter(Boolean).join('，')
  const line = (
    <>
      <span aria-hidden className="shrink-0 w-[var(--mark,2rem)] flex justify-start text-ink-2">{mark}</span>
      <span className="min-w-0 flex-1">
        <span className="sr-only">{it.kind === 'pa' && it.moves.map((m) => `${m.text}。`).join('')}{itemText(it)}</span>
        <span aria-hidden className="flex flex-wrap items-baseline gap-x-2 min-w-0">{w.who && <span className="font-display font-bold text-[17px] leading-[1.4] whitespace-nowrap">{w.who}</span>}{w.what && <span className="text-[14px] leading-[1.45] font-medium">{w.what}</span>}</span>
        {under && <span aria-hidden className={cx('text-[14px] leading-[1.45] text-ink-2', open ? 'block' : 'line-clamp-2')}>{under}</span>}
      </span>
      {score ? <ScoreFigure score={score} by={(it.side === 'us') === weTop ? 'away' : 'home'} /> : right}
      {onToggle && <ChevronDown aria-hidden className={cx('size-4 -mr-1 shrink-0 text-ink-2 transition-transform motion-reduce:transition-none', open && 'rotate-180')} />}
    </>
  )
  const cls = 'w-full flex items-center gap-3 min-h-[58px] py-[7px] text-left'
  return (
    <>
      {onToggle ? <button type="button" aria-expanded={open} onClick={onToggle} title={open ? '收起逐球' : '看每一球'} className={cx(cls, 'cursor-pointer focus-visible:[outline-offset:-2px]')}>{line}</button> : <div className={cls}>{line}</div>}
      {open && children}
    </>
  )
}

/** 「11:10」 after the play, the visitors first; the side that scored in ink (`by`; none: both). */
export function ScoreFigure({ score, by, size = 'text-[28px]', label = '得分後' }: { score: Score2; by?: 'away' | 'home'; size?: string; label?: string }) {
  const ink = (side: 'away' | 'home') => (by === undefined || by === side ? 'text-ink' : 'text-[var(--score-dim)]')
  return (
    <span className={cx('figure shrink-0 font-bold leading-none whitespace-nowrap tabular-nums', size)} aria-label={`${label} 客 ${score.away} 比 主 ${score.home}`} role="img">
      <span className={ink('away')}>{score.away}</span><span className="mx-0.5 text-[var(--score-dim)]">:</span><span className={ink('home')}>{score.home}</span>
    </span>
  )
}

/** The board's short words for any line of the live text; a substitution splits at its colon. */
export function shortOf(it: FeedItem): { who: string; what: string; back: string } {
  if (it.kind === 'pa' || it.kind === 'event') return it.words
  if (it.kind === 'live') return { who: it.who, what: '打擊中', back: it.plays.join('；') }
  const [a, ...b] = it.text.split('：')
  return b.length ? { who: '', what: a, back: b.join('：') } : { who: '', what: it.text, back: '' }
}

/** The mark before a play: the batter's place in the order (his hit filled in), an arrow for a runner, two for a substitution. */
export function PlayMark({ it }: { it: FeedItem }) {
  if (it.kind === 'sub') return <ArrowLeftRight className="size-6" strokeWidth={2} />
  if (it.kind === 'placed') return <Flag className="size-5" strokeWidth={2} />
  if (it.kind === 'event') return <ArrowRight className="size-6" strokeWidth={2.4} />
  const hit = it.kind === 'pa' && it.hit
  return <span data-order={it.order} className={cx('figure size-8 inline-flex items-center justify-center rounded-[8px] text-[17px] font-bold leading-none', hit ? (it.side === 'us' ? 'bg-[var(--ours)] text-[var(--ours-ink)]' : 'bg-[#6e6e75] text-white') : 'bg-surface-3 text-ink')}>{it.order ?? ''}</span>
}

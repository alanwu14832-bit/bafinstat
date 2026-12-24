import { useState } from 'react'
import { scoredItem, type FeedHalf, type FeedItem, type Score2 } from '../../data/broadcast'
import { cx } from '../../lib/format'
import { Card } from './Card'
import { hasDetail, PaDetail } from './Broadcast'
import { PlayRow, ScoreFigure } from './PlayRow'

type Row = { key: string; h: FeedHalf; it: FeedItem } | { key: string; h: FeedHalf; it: null; score: Score2 }

/** Every play that brought a run in, in the order they came. A half without 壘上紀錄 (an older import) that cannot say who came home on
 *  what is one row with its runs, so the scores down the list always add up. */
export function scoringRows(feed: FeedHalf[]): Row[] {
  const rows: Row[] = []
  let at: Score2 = { away: 0, home: 0 }
  for (const h of feed) {
    at = h.half === 'top' ? { ...at, away: at.away + h.runs } : { ...at, home: at.home + h.runs }
    const scored = h.items.filter((it) => it.kind !== 'live' && scoredItem(it)), told = scored.reduce((n, it) => n + ('runs' in it ? it.runs : 0), 0)
    if (!h.followed && h.runs > 0 && (told !== h.runs || scored.some((it) => !('score' in it) || !it.score))) rows.push({ key: h.key, h, it: null, score: at })
    else rows.push(...scored.map((it) => ({ key: it.key, h, it })))
  }
  return rows
}

/** 「▲1」: the half it was in. */
const HalfMark = ({ h }: { h: FeedHalf }) => <span className="figure text-[17px] leading-none font-bold text-ink whitespace-nowrap"><span className="text-ink-2 mr-[3px]">{h.half === 'top' ? '▲' : '▼'}</span>{h.inning}</span>

/**
 * 得分經過 (2026-12-24): every play that brought a run in, with the score after it. 即時比分 has the newest first; a game's page tells it from
 * the start (`story`), and there a play opens to its pitches and where the ball went, as in the 文字轉播.
 */
export function ScoringPlays({ feed, weTop, story, split, note = '還沒有得分', className }: { feed: FeedHalf[]; weTop: boolean; story?: boolean; /** many plays on a wide page: in two columns */ split?: boolean; /** nobody has scored */ note?: string; className?: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const rows = scoringRows(feed)
  if (!story) rows.reverse()
  return (
    <Card title="得分經過" still className={className} bodyClassName="!pb-3">
      {rows.length ? (
        <ul className={cx('m-0 p-0 list-none', rows.some((r) => r.h.inning >= 10) && '[--mark:39px]', split && '@min-[760px]/game:columns-2 gap-x-12')}>
          {rows.map((r) => (
            <li key={r.key} className="border-t border-border-strong break-inside-avoid">
              {r.it === null ? (
                <div className="flex items-center gap-3 min-h-[58px] py-[7px]">
                  <span aria-hidden className="shrink-0 w-[var(--mark,2rem)]"><HalfMark h={r.h} /></span>
                  <span className="min-w-0 flex-1"><span className="sr-only">{r.h.title} </span><span className="block text-[14px] leading-[1.45] font-medium">{r.h.runs} 分</span><span className="block text-[14px] leading-[1.45] text-ink-2">沒有壘上紀錄</span></span>
                  <ScoreFigure score={r.score} by={r.h.half === 'top' ? 'away' : 'home'} />
                </div>
              ) : (
                <PlayRow it={r.it} weTop={weTop} brief mark={<HalfMark h={r.h} />} open={!!open[r.key]} onToggle={story && hasDetail(r.it) ? () => setOpen((o) => ({ ...o, [r.key]: !o[r.key] })) : undefined}>
                  {hasDetail(r.it) && <PaDetail it={r.it} />}
                </PlayRow>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="pb-2 text-[14px] text-ink-2">{note}</p>}
    </Card>
  )
}

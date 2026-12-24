import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { finalBoard } from '../../data/boardPlay'
import type { PlayWords } from '../../data/broadcast'
import { blewSave } from '../../data/gameStars'
import { bestBatter } from '../../data/recap'
import { isIntra, sideNames, storedId } from '../../data/intrasquad'
import { LIVE_TEXT, resultText, type GameSummary } from '../../data/stats'
import { TEAM_NAME } from '../../data/seed'
import type { Dataset, Game } from '../../data/types'
import { rest, type Frame } from '../../lib/scoreMotion'
import { Button } from '../ui/Button'
import { OppMark } from '../ui/GameCard'
import { TeamLogo } from '../ui/TeamLogo'
import { boardHeight } from './boardSize'
import { ScoreBoard, useBoardSize, type BoardTeam } from './ScoreBoard'

const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']
/** 「12/13（日）」 */
export const dayText = (iso: string) => { const d = new Date(`${iso}T00:00:00`); return `${d.getMonth() + 1}/${d.getDate()}（${WEEKDAY[d.getDay()]}）` }

/** Between games (2026-11-27, drawn again 2026-12-24): how the last one ended on the board, and the next one under it. */
export function IdleBoard({ last, ds, next, note }: { last?: GameSummary; ds: Dataset; next?: Game; note?: string | null }) {
  return (
    <>
      <p className="sr-only">目前沒有進行中的比賽</p>
      {last && <FinalBoard g={last} ds={ds} head={<><span className="shrink-0 font-bold" style={{ color: 'var(--board-ink)' }}>最近一場</span><span className="min-w-0 truncate">{[dayText(last.game.date), last.game.tournament, last.game.venue].filter(Boolean).join('　')}</span></>}
        link={{ to: `/games?game=${encodeURIComponent(last.game.id)}`, text: '看這場的成績' }} />}
      {note && <p className="px-[var(--card-x)] text-[14px] text-critical-text">{note}</p>}
      <section aria-label="下一場" className="bg-surface rounded-[var(--radius)] shadow-[var(--shadow-card)] px-[var(--card-x)] py-[var(--card-y)]">
        <div className="flex items-center justify-between gap-4"><h2 className="card-title text-ink">下一場</h2><Button size="sm" variant="outline" to="/games?view=schedule" className="shrink-0">看賽程</Button></div>
        {next ? (
          <div className="mt-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
            <div className="min-w-0">
              <p className="font-display font-bold text-[20px] leading-[1.35] text-ink">vs {next.opponent}</p>
              <p className="text-[14px] leading-[1.6] text-ink-2">{[next.tournament, next.venue].filter(Boolean).join('　')}</p>
            </div>
            <p className="flex items-baseline gap-3 figure font-bold leading-none text-ink whitespace-nowrap"><span className="text-[40px]">{dayText(next.date)}</span>{next.time && <span className="text-[28px]">{next.time}</span>}</p>
          </div>
        ) : <p className="mt-1 text-[17px] text-ink-2">還沒排定</p>}
      </section>
    </>
  )
}

/** Who the last line of a finished game is about: the winning pitcher (and who saved it), else its best batter. */
export function decidedBy(g: GameSummary, ds: Dataset): PlayWords {
  const { winningPitcher: win, savePitcher: save, id } = g.game
  if (g.result === 'W' && win && !blewSave(g, ds, win)) return { who: win, what: '勝投', back: save ? `${save} 救援成功` : '' }
  // (a 隊內賽: either side's)
  const best = bestBatter(ds, ds.batting.filter((p) => storedId(p.gameId) === id))
  if (!best || !(best.h + best.rbi)) return { who: '', what: `${resultText(g.result, id)}　${g.runsUs}:${g.runsOpp}`, back: '' }
  return { who: best.name, what: `${best.ab} 打數 ${best.h} 安`, back: [best.hr && `${best.hr} 支全壘打`, best.rbi && `${best.rbi} 分打點`, best.r && `${best.r} 分得分`].filter(Boolean).join('　') }
}

/** How wide 「看這場的成績」 is. */
const LINK = 132
/** Where a game stands: over, being recorded, not known yet (the list of games in progress is on its way: no result until it is in), or
 *  without a single plate appearance (one that was started and left). */
export type GameStage = 'over' | 'live' | 'unsure' | 'empty'
/** No result yet: nobody has lost, no 勝. */
const undecided = (f: Frame): Frame => ({ ...f, plaque: null, score: [{ ...f.score[0], dim: 0 }, { ...f.score[1], dim: 0 }], line: [{ ...f.line[0], r: { ...f.line[0].r, dim: 0 } }, { ...f.line[1], r: { ...f.line[1].r, dim: 0 } }] })

/** A whole game on the board: the last one between games, and at the head of its own page. `onAway`: told when it has scrolled away. */
export function FinalBoard({ g, ds, head, link, stage = 'over', label, onAway }: { g: GameSummary; ds: Dataset; head: ReactNode; link?: { to: string; text: string }; stage?: GameStage; label?: string; onAway?: (away: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null), s = useBoardSize(box), away = g.game.homeAway === '客', intra = isIntra(g.game)
  // (a 隊內賽 has no 勝 for the team: both sides are ours, each with its own first character)
  const f = useMemo(() => { const over = rest(finalBoard(g, decidedBy(g, ds))); return stage !== 'over' ? undecided(over) : intra ? { ...over, plaque: null } : over }, [g, ds, stage, intra])
  const names = sideNames(g.game, TEAM_NAME), mark = (name: string) => (size: number) => <OppMark name={name} size={size} />
  const us: BoardTeam = { name: names.us, mark: intra ? mark(names.us) : (size) => <TeamLogo size={size} /> }, them: BoardTeam = { name: names.opp, mark: mark(names.opp) }
  const word = stage === 'unsure' ? '確認中' : stage === 'empty' ? '還沒紀錄' : stage === 'live' ? resultText('live', g.game.id).replace(LIVE_TEXT, '進行中') : undefined
  useEffect(() => {
    const el = box.current
    if (!el || !onAway || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => onAway(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-108px 0px 0px 0px' })
    io.observe(el)
    return () => { io.disconnect(); onAway(false) }
  }, [onAway])
  return (
    <section ref={box} data-bleed aria-label={label ?? `最近一場 ${resultText(g.result)} ${g.runsUs}:${g.runsOpp}`}>
      <ScoreBoard s={s} f={f} teams={away ? [us, them] : [them, us]} finished head={head} bases={word ?? '終場'} word={word} last=""
        side={link && <Link to={link.to} className="absolute inset-y-0 my-auto h-11 px-4 inline-flex items-center gap-1 rounded-[6px] text-[14px] font-bold whitespace-nowrap" style={{ right: s.pr, background: 'var(--board-ink)', color: 'var(--board)' }}>{link.text}<ChevronRight aria-hidden className="size-4 -mr-1" /></Link>} sideWidth={link ? LINK + s.pr + 8 : undefined} />
    </section>
  )
}

/** The board's place while the first list of games is on its way: its plates, empty (they breathe; the board itself keeps its black, so nothing flashes when the game stands on it). */
export function BoardWaiting() {
  const box = useRef<HTMLDivElement>(null), s = useBoardSize(box), slot = 'absolute rounded-[6px] bg-[var(--board-plate)] animate-pulse motion-reduce:animate-none'
  return (
    <div ref={box} data-bleed data-board aria-busy="true" aria-label="載入中" className="relative overflow-hidden bg-[var(--board)]" style={{ height: boardHeight(s) }}>
      {(['left', 'right'] as const).map((side) => <span key={side} className={slot} style={{ top: s.head + s.py, [side]: s.layout !== 'side' ? s.px : side === 'right' ? s.w - s.inset - s.faceW + s.px : s.inset + s.px, width: s.pw, height: s.ph }} />)}
      <span className={slot} style={s.layout === 'side' ? { left: s.inset + s.faceW + s.lsP, right: s.pr, top: s.head + s.lsT + s.lh, height: s.ch * 2 } : { left: s.lsP, right: s.lsP, top: s.head + s.top + s.lsT + s.lh, height: s.ch * 2 }} />
    </div>
  )
}

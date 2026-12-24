import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import type { LineCell, Meetings } from '../../data/pregame'
import { recordWords } from '../../data/seasonBoard'
import { resultText } from '../../data/stats'
import { mdw, readerDate } from '../../lib/dates'
import { cx } from '../../lib/format'
import { OppMark } from '../ui/GameCard'
import { Plate } from '../ui/Plate'
import { TeamLogo } from '../ui/TeamLogo'

const WORDS = ['', '', '兩', '三', '四', '五', '六', '七', '八', '九', '十']
/** 「兩場」, 「十場」, 「11 場」 */
const games = (n: number) => (WORDS[n] ? `${WORDS[n]}場` : `${n} 場`)
/** the meetings named one by one; the ones before them are one line (更早 N 場) */
const NAMED = 3

/** 「1 勝 0 敗」 as figures with their words small beside them, the opening's second level. */
function Record({ w, l, t }: { w: number; l: number; t: number }) {
  return (
    <p role="img" aria-label={recordWords({ w, l, t })} className="m-0 flex items-baseline gap-x-2 @2xl/lead:gap-x-2.5 leading-none">
      {[[w, '勝'], [l, '敗'], ...(t ? [[t, '和']] : [])].map(([n, word]) => (
        <span key={word} className="flex items-baseline gap-x-[3px]"><span className="figure proportional-nums font-bold text-[28px] @5xl/lead:text-[40px]">{n}</span><span className="text-[14px] font-medium">{word}</span></span>
      ))}
    </p>
  )
}

/**
 * The meetings as a line score hung on plates (2026-12-24): our runs over theirs, an inning a column, the total at the end, the side
 * that has fewer grey. All the meetings are added up; X: at home and ahead, the last half was not needed; an empty place: nobody batted.
 */
function LineScore({ line, us, opp, opponent, of }: { line: Meetings['line']; us: number; opp: number; opponent: string; /** how many meetings are in it */ of: number }) {
  const n = line.us.length, long = n > 9
  const rows: Array<{ who: string; mark: ReactNode; cells: LineCell[]; total: number; dim: boolean }> = [
    { who: '我隊', mark: <TeamLogo size={32} className="size-full! border-0 [&_img]:size-[92%]!" />, cells: line.us, total: us, dim: us < opp },
    { who: opponent, mark: <OppMark name={opponent} size={32} />, cells: line.opp, total: opp, dim: opp < us },
  ]
  const head = 'figure font-semibold text-[14px] leading-[20px] text-center text-[var(--board-soft)]'
  const plate = 'flex! w-full h-10 @min-[400px]/meet:h-11 @min-[520px]/meet:h-14 rounded-[4px] @min-[520px]/meet:rounded-[6px]'
  const figure = long ? 'text-[14px] @min-[400px]/meet:text-[17px] @min-[520px]/meet:text-[20px]' : 'text-[17px] @min-[400px]/meet:text-[20px] @min-[520px]/meet:text-[28px]'
  const wide = Math.max(us, opp) > 99
  return (
    <div role="table" aria-label={of > 1 ? `${games(of)}交手合計的逐局比分` : '交手的逐局比分'}
      className={cx('grid justify-start items-center gap-y-1 [--mark:22px] [--cell:40px] @min-[400px]/meet:[--mark:26px] @min-[400px]/meet:[--cell:48px] @min-[520px]/meet:[--mark:32px] @min-[520px]/meet:[--cell:62px]', long ? 'gap-x-0.5 @min-[400px]/meet:gap-x-[3px]' : 'gap-x-[3px] @min-[520px]/meet:gap-x-1', wide ? '[--sum:52px] @min-[520px]/meet:[--sum:84px]' : '[--sum:44px] @min-[400px]/meet:[--sum:54px] @min-[520px]/meet:[--sum:72px]')}
      style={{ gridTemplateColumns: `calc(var(--mark) + 5px) repeat(${n}, minmax(0, var(--cell))) calc(var(--sum) + 5px)` }}>
      <div role="row" className="contents">
        <span role="columnheader"><span className="sr-only">隊伍</span></span>
        {line.us.map((_, i) => <span key={i} role="columnheader" className={head}><span className="sr-only">第 </span>{i + 1}<span className="sr-only"> 局</span></span>)}
        <span role="columnheader" className="pl-[5px] text-center text-[14px] leading-[20px] font-bold whitespace-nowrap">{of > 1 ? '合計' : '總分'}</span>
      </div>
      {rows.map((r) => (
        <div key={r.who} role="row" className="contents">
          <span role="rowheader"><span aria-hidden className="flex size-[var(--mark)] [&>*]:size-full! [&>*]:rounded-[5px]!">{r.mark}</span><span className="sr-only">{r.who}</span></span>
          {r.cells.map((v, i) => <span key={i} role="cell" className="flex">{v === null ? <Plate tone="slot" className={plate} /> : <Plate tone={v === 'X' ? 'dim' : 'ink'} className={cx(plate, figure)}>{v}</Plate>}</span>)}
          <span role="cell" className="flex pl-[5px]"><Plate tone={r.dim ? 'dim' : 'ink'} className={cx(plate, 'text-[28px] @min-[520px]/meet:text-[40px]')}>{r.total}</Plate></span>
        </div>
      ))}
    </div>
  )
}

/**
 * 交手 (2026-12-24): the record against this team, what each inning brought, and every meeting a way into its game. One meeting: its
 * score stands in the totals already, so its line only says when and where.
 */
export function MeetingsBoard({ meetings: m, opponent, year, onEarlier }: { meetings: Meetings; opponent: string; /** the game's own: a meeting of another year is dated in full */ year: string; /** more meetings than are named: all of them */ onEarlier: () => void }) {
  const alone = m.games.length === 1, named = m.games.length > NAMED + 1 ? m.games.slice(0, NAMED) : m.games, rest = m.games.length - named.length
  const day = (date: string) => (date.startsWith(year) ? mdw(date) : readerDate(date))
  const full = !alone && named.some((s) => !s.game.date.startsWith(year)) // (the scores stand one under the other)
  const row = 'group/m w-full min-h-11 flex items-center gap-x-3 border-t border-[var(--board-line)] text-left'
  return (
    <section aria-label="交手紀錄" className="@container/meet min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex items-baseline gap-x-4 @5xl/lead:gap-x-5">
          <h2 className="font-display font-bold text-[20px] @5xl/lead:text-[28px] leading-[1.3]">交手</h2>
          {/* (the only one so far is still going on: there is no record yet, and its line says so) */}
          {m.w + m.l + m.t > 0 && <Record w={m.w} l={m.l} t={m.t} />}
        </div>
        {!alone && <span className="text-[14px] text-[var(--board-soft)] whitespace-nowrap">{games(m.games.length)}合計</span>}
      </div>
      {m.line.us.length > 0 && <div className="mt-3 @2xl/lead:mt-3.5 @5xl/lead:mt-5"><LineScore line={m.line} us={m.runsUs} opp={m.runsOpp} opponent={opponent} of={m.games.length} /></div>}
      <ul className="m-0 p-0 list-none mt-4 @5xl/lead:mt-[26px]">
        {named.map((s) => (
          <li key={s.game.id}>
            <Link to={`/games?game=${encodeURIComponent(s.game.id)}`} className={row}
              aria-label={`${day(s.game.date)} ${s.runsUs}:${s.runsOpp} ${resultText(s.result, s.game.id)}，${s.game.tournament}`}>
              <span className={cx('figure font-semibold text-[17px] leading-none whitespace-nowrap', !alone && (full ? 'min-w-[130px]' : 'min-w-[95px]'))}>{day(s.game.date)}</span>
              {!alone && <span className="flex items-baseline gap-x-2 whitespace-nowrap"><span className="figure font-bold text-[20px] leading-none min-w-[50px]">{s.runsUs}:{s.runsOpp}</span><span className={cx('text-[14px] font-bold', s.result !== 'W' && 'text-[var(--board-soft)]')}>{resultText(s.result, s.game.id)}</span></span>}
              {alone && s.result === 'live' && <span className="text-[14px] font-bold whitespace-nowrap">{resultText(s.result, s.game.id)}</span>}
              <span className="min-w-0 flex-1 truncate text-[14px] text-[var(--board-soft)]">{[s.game.tournament, alone && s.game.venue].filter(Boolean).join('　')}</span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-[var(--board-soft)] transition-transform motion-reduce:transition-none group-hover/m:translate-x-0.5 print:hidden" />
            </Link>
          </li>
        ))}
        {rest > 0 && <li><button type="button" onClick={onEarlier} className={cx(row, 'text-[14px] font-medium cursor-pointer bg-transparent')}>更早 {rest} 場<ChevronRight aria-hidden className="ml-auto size-4 shrink-0 text-[var(--board-soft)] print:hidden" /></button></li>}
      </ul>
    </section>
  )
}

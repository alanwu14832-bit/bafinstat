import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/format'
import { mdw, monthDay } from '../../lib/dates'
import { recordText, recordWords, seasonColumns, type Tally } from '../../data/seasonBoard'
import { liveText, resultText, type GameSummary } from '../../data/stats'
import { isSuspendedGame } from '../../data/liveGames'
import type { Game } from '../../data/types'
import { LiveDot } from './ResultBadge'
import { Plate, type PlateTone } from './Plate'
import { TeamLogo } from './TeamLogo'

/**
 * How many games get a column of their own: seven, fewer where seven would leave a column narrower than the date over it (a small
 * phone, a narrow window). `band` is the opening's width, `room` what its words have of it.
 */
export function gamesThatFit(band: number, room: number, next: boolean): number {
  if (!band || !room) return 7
  // what stands beside the games (the sides' names, 總分, 每場), the space between two columns, a column's least width
  const [beside, gap, least] = band >= 1024 ? [342, 8, 56] : band >= 672 ? [250, 6, 43] : [79, 3, 25.5]
  const columns = Math.floor((room - beside + gap) / (least + gap))
  return Math.max(1, Math.min(7, columns - 1 - (next ? 1 : 0)))
}
function useGamesThatFit(next: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const [n, setN] = useState(7)
  useLayoutEffect(() => {
    const el = ref.current, lead = el?.closest('.lead')
    if (!el || !lead) return
    const read = () => setN(gamesThatFit(lead.clientWidth, el.clientWidth, next))
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [next])
  return { ref, n }
}

/** the board's own figures: as on the plates, each as wide as it is (a column of dates is no column of sums) */
const FIG = '[font-family:var(--font-figure)] lining-nums'
/** a name written downwards: Chinese stands upright with whatever Latin is in it, a name all in Latin lies on its side */
const lies = (name: string) => /^[\x20-\x7e]+$/.test(name)
/** …each of those Latin letters in a character's own square (Safari gives an upright one its flat height: the A of 資機霸A stood on 霸) */
const downwards = (name: string): ReactNode => (/[\x21-\x7e]/.test(name) && !lies(name) ? Array.from(name).map((c, i) => (/[\x21-\x7e]/.test(c) ? <span key={i} className="[text-combine-upright:all]">{c}</span> : c)) : name)
/** The figure's size: three digits (更早's sums, a season's total) take the next size down where the plate is narrow. */
const GAME = 'text-[20px] @2xl/lead:text-[40px]', SUM3 = 'text-[17px] @2xl/lead:text-[28px] @5xl/lead:text-[40px]'

// (the line is wider than the letters: cut at 14 px the right edge of a bold 大 went with the overflow)
const NAME_DOWN = 'max-h-[102px] overflow-hidden text-ellipsis whitespace-nowrap font-bold text-[14px] leading-[18px] [writing-mode:vertical-rl]'
// (text-[11px] is the 12 px of the nine sizes: a date over a narrow column is read like an axis tick)
const DAY = cx(FIG, 'row-start-2 @2xl/lead:row-start-1 @2xl/lead:mb-[calc(var(--between)*-1)] font-semibold text-[11px] leading-[15px] @2xl/lead:text-[14px] @2xl/lead:leading-[20px] text-[var(--board-soft)] whitespace-nowrap')
/** The head of a game's column: the day and the other team, whose name is written downwards on a phone (beside another one it keeps a
 *  letter's width clear and takes a second line for that: 世新大學 政治大學 海洋大學 read as one long word). */
const Head = ({ date, name }: { date: string; name: string }) => (
  <>
    <span className={cx('row-start-1 @2xl/lead:row-start-2', NAME_DOWN, lies(name) ? '[font-family:var(--font-figure-body)]' : '[text-orientation:upright]',
      '@2xl/lead:[writing-mode:horizontal-tb] @2xl/lead:max-h-none @2xl/lead:w-full @2xl/lead:px-px @2xl/lead:whitespace-normal @2xl/lead:text-center @2xl/lead:text-balance @2xl/lead:[overflow-wrap:anywhere] @2xl/lead:line-clamp-2')}>{downwards(name)}</span>
    <span className={DAY}>{date}</span>
  </>
)
/** How a column ended, under its plates. Every column is as tall from its first plate down, so the plates line up however long a name is. */
const Foot = ({ children, small }: { children?: ReactNode; small?: boolean }) => (
  <span className={cx('row-start-5 h-4 @2xl/lead:h-5 inline-flex items-center justify-center gap-1 font-bold leading-none whitespace-nowrap text-[var(--board-soft)]', small ? 'text-[11px] @2xl/lead:text-[14px]' : 'text-[14px]')}>{children}</span>
)
/** 總分, 每場: a word over its plates, on the line the names stand on */
const Sum = ({ name, children }: { name: string; children: ReactNode }) => (
  <>
    <span className="font-bold text-[14px] leading-[15px] @2xl/lead:leading-[18px] whitespace-nowrap">{name}</span>
    {children}
    <Foot />
  </>
)
/** One column = five rows, the same rows for every column (the day, the name, the two plates, how it ended): the days stand on one
 *  line however many lines a name takes. */
const ROWS = 'grid-rows-[repeat(5,auto)] gap-y-[var(--between)]', FIVE = 'grid row-span-full grid-rows-subgrid content-end grid-cols-1 min-w-0'
const COLUMN = cx(FIVE, 'press items-end justify-items-center rounded-[6px] [&_.plate]:transition-[background-color] hover:[&_.plate]:bg-[color-mix(in_srgb,var(--board-plate)_90%,var(--board-ink))]')
const PLATE = 'flex! w-full rounded-[4px] @2xl/lead:rounded-[5px]', ONE = 'h-[var(--plate)]'

/** Ours over theirs: the side that lost is dim; a tie, or a game still being played (`open`), keeps both bright. */
const Pair = ({ us, opp, size, open }: { us: number; opp: number; size?: string; open?: boolean }) => (
  <>{[[us, !open && us < opp], [opp, !open && opp < us]].map(([v, lost], i) => <Plate key={i} tone={(lost ? 'dim' : 'ink') as PlateTone} className={cx(PLATE, ONE, i ? 'row-start-4' : 'row-start-3', size ?? (Number(v) > 99 ? SUM3 : GAME))}>{v}</Plate>)}</>
)

function GameColumn({ s }: { s: GameSummary }) {
  const { game } = s, live = s.result === 'live', off = live && isSuspendedGame(game.id)
  const name = `${mdw(game.date)}對${game.opponent}，${live ? `${liveText(game.id)}，目前 ` : ''}${s.runsUs} 比 ${s.runsOpp}${live ? '' : `，${resultText(s.result)}`}`
  return (
    <Link to={`/games?game=${encodeURIComponent(game.id)}`} aria-label={name} title={name} className={COLUMN}>
      <Head date={monthDay(game.date)} name={game.opponent} />
      <Pair us={s.runsUs} opp={s.runsOpp} open={live} />
      {live ? <Foot>{off ? <span>保留<span className="hidden @2xl/lead:inline">中</span></span> : <><LiveDot /><span className="hidden @2xl/lead:inline">進行中</span></>}</Foot>
        : <Foot><span className={cx(s.result === 'W' && 'text-[var(--board-ink)]')}>{resultText(s.result)}</span></Foot>}
    </Link>
  )
}

function EarlierColumn({ t }: { t: Tally }) {
  const name = `更早 ${t.games} 場，${t.us} 比 ${t.opp}，${recordWords(t)}：全部比賽`
  return (
    <Link to="/games?view=results" aria-label={name} title={name} className={COLUMN}>
      <span className={cx('row-start-1 @2xl/lead:hidden', NAME_DOWN, '[text-orientation:upright]')}>更早</span>
      <span className={DAY}><span className="hidden @2xl/lead:inline [font-family:var(--font-body)]">更早</span><span className="@2xl/lead:hidden">{t.games} 場</span></span>
      <span className="hidden @2xl/lead:block row-start-2 font-bold text-[14px] leading-[18px] whitespace-nowrap">{t.games} 場</span>
      <Pair us={t.us} opp={t.opp} size={Math.max(t.us, t.opp) > 99 ? SUM3 : GAME} />
      <Foot small={recordText(t).length > 4}><span className={FIG}>{recordText(t)}</span></Foot>
    </Link>
  )
}

/** The next game: a place on the board nobody has hung a number on yet. */
function NextColumn({ g }: { g: Game }) {
  const side = g.homeAway === '客' ? '客場' : '主場'
  const name = `下一場 ${mdw(g.date)}${g.time ? `${g.time} ` : ''}對${g.opponent}，${side}${g.venue ? `，${g.venue}` : ''}`
  return (
    <Link to="/games?view=schedule" aria-label={name} title={name} className={COLUMN}>
      <Head date={monthDay(g.date)} name={g.opponent} />
      <Plate tone="slot" className={cx(PLATE, 'row-start-3 row-span-2 h-full! flex-col gap-0.5')}>
        {g.time && <span className={cx(FIG, 'font-bold text-[11px] @2xl/lead:text-[17px] @5xl/lead:text-[20px] leading-[1.35]')}>{g.time}</span>}
        <span className="font-medium text-[11px] @2xl/lead:text-[14px] leading-[1.35] text-[var(--board-soft)]">{side}</span>
      </Plate>
      <Foot><span className="hidden @2xl/lead:inline font-medium">下一場</span></Foot>
    </Link>
  )
}

/** the board's box: a label column, the games, 總分 and (from an iPad up) 每場; the plates' height and the space between them. The games
 *  take what their columns want (`--games`, from `wide`) and no more: the totals stand beside them however short the season still is. */
const GRID = cx('grid justify-start items-end gap-x-[var(--gap)] [--gap:3px] [--column:52px] [--wide:1.25fr] [--plate:40px] [--between:5px] grid-cols-[24px_minmax(0,var(--games))_auto]',
  '@2xl/lead:[--gap:6px] @2xl/lead:[--column:84px] @2xl/lead:[--wide:1fr] @2xl/lead:[--plate:60px] @2xl/lead:[--between:6px] @2xl/lead:grid-cols-[84px_minmax(0,var(--games))_auto_44px]',
  '@5xl/lead:[--gap:8px] @5xl/lead:[--plate:64px] @5xl/lead:[--between:8px] @5xl/lead:grid-cols-[118px_minmax(0,var(--games))_auto_72px] @min-[72.5rem]/lead:grid-cols-[160px_minmax(0,var(--games))_auto_72px]')
const wide = (columns: number) => ({ '--games': `calc(${columns} * (var(--column) + var(--gap)) - var(--gap))` }) as CSSProperties
const SIDE = 'h-[var(--plate)] flex items-center gap-3'
/** the two sides' names, on the plates' own rows */
const Sides = () => (
  <div aria-hidden className="flex flex-col gap-[var(--between)] leading-none whitespace-nowrap font-medium text-[11px] text-[var(--board-soft)] @2xl/lead:font-display @2xl/lead:font-bold @2xl/lead:text-[20px] @2xl/lead:text-[var(--board-ink)]">
    <span className={SIDE}><TeamLogo size={36} className="size-[22px]! rounded-[4px]! @2xl/lead:size-[30px]! @2xl/lead:rounded-[6px]! @5xl/lead:size-9! @5xl/lead:rounded-[7px]! border-0 [&_img]:size-[92%]!" /><span className="hidden @2xl/lead:inline">我隊</span></span>
    <span className={SIDE}><span className="hidden @2xl/lead:block w-[30px] @5xl/lead:w-9" />對手</span>
    <Foot />
  </div>
)
/** 總分's column (`big`: three figures) */
const sumBox = (big?: boolean) => cx('col-start-3 ml-[5px] @2xl/lead:ml-2 @5xl/lead:ml-6 flex flex-col items-center gap-[var(--between)]', big ? 'w-[50px] @2xl/lead:w-[96px]' : 'w-11 @2xl/lead:w-[84px]', '@5xl/lead:w-[104px]')
const games = cx(ROWS, 'min-w-0 grid m-0 p-0 list-none')
/** One column like the other; on a phone an end that has more to say has a quarter more room: 更早's sums of three figures (`first`),
 *  the next game's time (`last`). */
const tracks = (columns: number, { first, last }: { first?: boolean; last?: boolean } = {}) => ({ columnGap: 'var(--gap)',
  gridTemplateColumns: Array.from({ length: columns }, (_, i) => `minmax(0, ${(first && i === 0) || (last && i === columns - 1) ? 'var(--wide)' : '1fr'})`).join(' ') })

/**
 * 整季計分牌 (2026-12-24): the season as one line score under the record on 總覽. A column a game, oldest on the left, each leading
 * to its game; the ones before the newest seven in one column; the next scheduled game an empty place at the end; then the total and
 * the average a game. It stands on the opening's own dark ground (inside `.lead`).
 */
export function SeasonBoard({ summaries, next }: { summaries: GameSummary[]; next?: Game }) {
  const { ref, n } = useGamesThatFit(!!next)
  const { earlier, games: shown, total } = useMemo(() => seasonColumns(summaries, n), [summaries, n])
  if (!shown.length && !next) return null
  const columns = shown.length + (earlier ? 1 : 0) + (next ? 1 : 0)
  // one game's total is that game again
  const sums = total.games > 1
  const big = Math.max(total.us, total.opp) > 99
  const each = (v: number) => (v / total.games).toFixed(1)
  return (
    <div className="lead-in pt-3 pb-5 @2xl/lead:pt-4 @2xl/lead:pb-6 @5xl/lead:pt-5 @5xl/lead:pb-[26px]">
      <div ref={ref} className={GRID} style={wide(columns)}>
        <Sides />
        <ol aria-label="各場比分" className={games} style={tracks(columns, { first: !!earlier && Math.max(earlier.us, earlier.opp) > 99, last: !!next })}>
          {earlier && <li className={FIVE}><EarlierColumn t={earlier} /></li>}
          {shown.map((s) => <li key={s.game.id} className={FIVE}><GameColumn s={s} /></li>)}
          {next && <li className={FIVE}><NextColumn g={next} /></li>}
        </ol>
        {sums && (
          <>
            <p className="sr-only">{`總分 ${total.us} 比 ${total.opp}，每場 ${each(total.us)} 比 ${each(total.opp)}`}</p>
            <div aria-hidden className={sumBox(big)}>
              <Sum name="總分"><Pair us={total.us} opp={total.opp} size="text-[28px] @2xl/lead:text-[60px]" /></Sum>
            </div>
            <div aria-hidden className="hidden @2xl/lead:flex flex-col items-center gap-[var(--between)]">
              <Sum name="每場">
                {[total.us, total.opp].map((v, i) => <span key={i} className={cx(FIG, ONE, 'flex items-center font-bold text-[20px] @5xl/lead:text-[28px] leading-none', v < (i ? total.us : total.opp) && 'text-[var(--board-dim)]')}>{each(v)}</span>)}
              </Sum>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const Slots = () => <><Plate tone="slot" className={cx(PLATE, ONE, 'row-start-3')} /><Plate tone="slot" className={cx(PLATE, ONE, 'row-start-4')} /></>
/** The board before its numbers are here: the empty places of one, so nothing under it moves when they come. */
export const SeasonBoardWaiting = () => (
  <div aria-hidden className="lead-in pt-3 pb-5 @2xl/lead:pt-4 @2xl/lead:pb-6 @5xl/lead:pt-5 @5xl/lead:pb-[26px]">
    <div className={GRID} style={wide(8)}>
      <Sides />
      <div className={games} style={tracks(8)}>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={FIVE}>
            <span className="row-start-1 h-[59px] @2xl/lead:h-[calc(20px-var(--between))]" /><span className="row-start-2 h-[15px] @2xl/lead:h-[18px]" />
            <Slots /><Foot />
          </div>
        ))}
      </div>
      <div className={sumBox()}><Slots /><Foot /></div>
    </div>
  </div>
)

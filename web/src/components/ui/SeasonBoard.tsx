import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/format'
import { daysBetween, localDate, mdw, monthDay, weekday } from '../../lib/dates'
import { recordText, recordWords, seasonColumns, tally, type Tally } from '../../data/seasonBoard'
import { boardLine, liveText, resultText, type GameSummary } from '../../data/stats'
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
    <span data-name className={cx('row-start-1 @2xl/lead:row-start-2', NAME_DOWN, lies(name) ? '[font-family:var(--font-figure-body)]' : '[text-orientation:upright]',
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

/** Who decided a game, in a few words: 「勝投」 「蔡奇霖」. */
export interface BoardStar { label: string; name: string }
/** the room one inning takes in an open column (a nine-inning game's a little less), the drawer's edge before the plate, the plate itself:
 *  so that the other columns keep the width of a four-letter name */
const cellOf = (innings: number) => (innings > 7 ? 20 : 24)
const DRAWER_END = 12, OPEN_PLATE = 76
const drawerWidth = (innings: number) => innings * cellOf(innings) + DRAWER_END
const IN_DRAWER = 'col-start-1 justify-self-stretch overflow-hidden min-w-0'
/** A game's innings, uncovered from the first to the last as its plate moves aside: they lie under it, as wide as they will be. */
function Drawer({ s, innings, stars }: { s: GameSummary; innings: number; stars: BoardStar[] }) {
  const cells = (side: 'us' | 'opp') => { const l = boardLine(s, side); return Array.from({ length: innings }, (_, i) => l[i] ?? null) }
  const box = { width: drawerWidth(innings) }, cell = { width: cellOf(innings) }
  return (
    <>
      <span aria-hidden data-drawer className={cx(IN_DRAWER, 'row-start-1 mb-[calc(var(--between)*-1)] self-end')}><span style={box} className="season-more block text-[14px] leading-[20px] text-[var(--board-soft)] whitespace-nowrap">週{weekday(s.game.date)}{s.game.tournament && `・${s.game.tournament}`}</span></span>
      <span aria-hidden data-drawer className={cx(IN_DRAWER, 'row-start-2 self-end')}><span style={box} className="season-more flex">{Array.from({ length: innings }, (_, i) => <span key={i} style={cell} className={cx(FIG, 'text-center font-semibold text-[11px] leading-[18px] text-[var(--board-soft)]')}>{i + 1}</span>)}</span></span>
      {(['us', 'opp'] as const).map((side) => (
        <span key={side} aria-hidden data-drawer className={cx(IN_DRAWER, ONE, side === 'us' ? 'row-start-3' : 'row-start-4', 'self-stretch rounded-l-[5px] bg-[var(--board-slot)] shadow-[inset_0_1px_3px_rgb(0_0_0/0.8)]')}>
          <span style={box} className="season-more h-full flex items-center">
            {cells(side).map((v, i) => <span key={i} style={cell} className={cx(FIG, 'text-center font-bold text-[20px] leading-none', v ? 'text-[var(--board-ink)]' : 'text-[var(--board-dim)]')}>{v ?? ''}</span>)}
          </span>
        </span>
      ))}
      <span aria-hidden data-drawer className={cx(IN_DRAWER, 'row-start-5 h-5')}><span style={box} className="season-more flex items-center h-5 gap-x-3 text-[14px] leading-none whitespace-nowrap text-[var(--board-soft)]">
        {stars.slice(0, 2).map((x) => <span key={x.label} className="truncate">{x.label} <b className="font-bold text-[var(--board-ink)]">{x.name}</b></span>)}
      </span></span>
    </>
  )
}
/** In a column that can open, the plate keeps its side and the drawer takes the rest. */
const OPENS = 'grid-cols-[minmax(0,1fr)_minmax(0,calc(var(--column)+(76px-var(--column))*var(--open)))]! [&>*:not([data-drawer])]:col-start-2'

function GameColumn({ s, innings, stars }: { s: GameSummary; innings: number; stars: BoardStar[] }) {
  const { game } = s, live = s.result === 'live', off = live && isSuspendedGame(game.id)
  const name = `${mdw(game.date)}對${game.opponent}，${live ? `${liveText(game.id)}，目前 ` : ''}${s.runsUs} 比 ${s.runsOpp}${live ? '' : `，${resultText(s.result)}`}`
  return (
    <Link to={`/games?game=${encodeURIComponent(game.id)}`} aria-label={name} className={cx(COLUMN, OPENS)}>
      <Drawer s={s} innings={innings} stars={stars} />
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
    <Link to="/games?view=results" aria-label={name} className={COLUMN}>
      <span className={cx('row-start-1 @2xl/lead:hidden', NAME_DOWN, '[text-orientation:upright]')}>更早</span>
      <span className={DAY}><span className="hidden @2xl/lead:inline [font-family:var(--font-body)]">更早</span><span className="@2xl/lead:hidden">{t.games} 場</span></span>
      <span className="hidden @2xl/lead:block row-start-2 font-bold text-[14px] leading-[18px] whitespace-nowrap">{t.games} 場</span>
      <Pair us={t.us} opp={t.opp} size={Math.max(t.us, t.opp) > 99 ? SUM3 : GAME} />
      <Foot small={recordText(t).length > 4}><span className={FIG}>{recordText(t)}</span></Foot>
    </Link>
  )
}

const inDays = (date: string, today: string) => { const n = daysBetween(today, date); return n <= 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '後天' : `${n} 天後` }
/** The next game: a place on the board nobody has hung a number on yet. */
function NextColumn({ g, innings, met, today }: { g: Game; innings: number; met?: string; today: string }) {
  const side = g.homeAway === '客' ? '客場' : '主場'
  const name = `下一場 ${mdw(g.date)}${g.time ? `${g.time} ` : ''}對${g.opponent}，${side}${g.venue ? `，${g.venue}` : ''}`
  const box = { width: drawerWidth(innings) }
  return (
    <Link to="/games?view=schedule" aria-label={name} className={cx(COLUMN, OPENS)}>
      <span aria-hidden data-drawer className={cx(IN_DRAWER, 'row-start-1 mb-[calc(var(--between)*-1)] self-end')}><span style={box} className="season-more block text-[14px] leading-[20px] text-[var(--board-soft)] whitespace-nowrap">週{weekday(g.date)}{g.tournament && `・${g.tournament}`}</span></span>
      <span aria-hidden data-drawer className={cx(IN_DRAWER, 'row-start-3 row-span-2 self-stretch rounded-l-[5px] bg-[var(--board-slot)] shadow-[inset_0_1px_3px_rgb(0_0_0/0.8)]')}><span style={box} className="season-more h-full pl-5 flex flex-col justify-center gap-1 whitespace-nowrap">
        <span className="font-display font-bold text-[28px] leading-[1.2]">{inDays(g.date, today)}</span>
        <span className="text-[14px] leading-[1.4] text-[var(--board-soft)] truncate">{[met, g.venue].filter(Boolean).join('・')}</span>
      </span></span>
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
/** one game after the other is hung on the board (index.css .hung): this long apart, and how long a plate takes to hang still */
const HANG_EVERY = 75, HANG_FOR = 300
/** …once for every time the site is opened: back on 總覽 they hang there already */
let hungBefore = false
/** How many of the games hang so far, and whether they are still being hung. */
function useHanging(wanted: boolean | undefined, games: number): { up: number; hanging: boolean } {
  const [hanging, setHanging] = useState(() => !!wanted && !hungBefore && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [up, setUp] = useState(0), from = useRef(0)
  useEffect(() => { if (wanted) hungBefore = true }, [wanted])
  useLayoutEffect(() => {
    if (!hanging) return
    from.current ||= performance.now()
    const timer = window.setInterval(() => {
      const past = performance.now() - from.current
      setUp(Math.max(0, Math.min(games, Math.floor((past - HANG_FOR * 0.4) / HANG_EVERY) + 1)))
      if (past > (games + 2) * HANG_EVERY + HANG_FOR) setHanging(false)
    }, 25)
    return () => window.clearInterval(timer)
  }, [hanging, games])
  return { up: hanging ? up : games, hanging }
}

export function SeasonBoard({ summaries, next, starsOf, metOf, today = localDate(), hang }: {
  summaries: GameSummary[]; next?: Game
  /** who decided a game; how the last meeting with a team went */
  starsOf?: (s: GameSummary) => BoardStar[]; metOf?: (g: Game) => string | undefined; today?: string
  /** the first time, hang the games one after the other, the total adding up */
  hang?: boolean
}) {
  const { ref, n } = useGamesThatFit(!!next)
  const { earlier, games: shown, total: whole } = useMemo(() => seasonColumns(summaries, n), [summaries, n])
  const { up, hanging } = useHanging(hang, shown.length)
  const total = useMemo(() => (up >= shown.length ? whole : tally(summaries.slice(0, summaries.length - shown.length + up))), [up, shown.length, summaries, whole])
  const list = useRef<HTMLOListElement>(null), rest = useRef(0)
  const [at, setAt] = useState<{ key: string; share: number; names: number } | null>(null)
  useEffect(() => () => window.clearTimeout(rest.current), [])
  const innings = Math.max(0, ...shown.map((s) => Math.max(s.playedUs ?? s.lineUs.length, s.playedOpp ?? s.lineOpp.length)))
  if (!shown.length && !next) return null
  const columns = shown.length + (earlier ? 1 : 0) + (next ? 1 : 0)
  // one game's total is that game again
  const sums = whole.games > 1
  const big = Math.max(whole.us, whole.opp) > 99
  const each = (v: number, of = total) => (v / Math.max(1, of.games)).toFixed(1)
  const order = [...(earlier ? ['earlier'] : []), ...shown.map((s) => s.game.id), ...(next ? ['next'] : [])]
  /** what the open column takes against the others: the drawer and its plate, as long as they keep the width of two digits */
  const share = () => {
    const el = list.current, gap = 8
    if (!el || (el.closest('.lead')?.clientWidth ?? 0) < 1024) return 1
    const room = el.clientWidth - gap * (columns - 1), wide = drawerWidth(innings) + OPEN_PLATE, others = (room - wide) / Math.max(1, columns - 1)
    return others >= 46 ? wide / others : 1
  }
  /** how tall the names' row is with every column as wide as the next (the second of the board's five rows) */
  const names = () => { const h = list.current ? parseFloat(getComputedStyle(list.current).gridTemplateRows.split(' ')[1]) : 0; return Number.isFinite(h) ? h : 0 }
  const go = (key: string | null, ms: number) => {
    window.clearTimeout(rest.current)
    rest.current = window.setTimeout(() => setAt((was) => (key ? { key, share: share(), names: was?.names || names() } : null)), ms)
  }
  const hold = (key: string) => ({
    onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse') go(key === 'earlier' ? null : key, at ? 40 : 80) },
    onFocus: () => go(key === 'earlier' ? null : key, 0), onBlur: () => go(null, 120),
  })
  const openAt = at && at.share > 1 ? at : null
  const cols = tracks(columns, { first: !!earlier && Math.max(earlier.us, earlier.opp) > 99, last: !!next })
  if (openAt?.names) Object.assign(cols, { gridTemplateRows: `auto ${openAt.names}px auto auto auto`, '--lines': Math.max(1, Math.round(openAt.names / 18)) })
  if (openAt) cols.gridTemplateColumns = order.map((k) => `minmax(0, ${k === openAt.key ? openAt.share.toFixed(3) : 1}fr)`).join(' ')
  const opens = (key: string) => ({ ...hold(key), 'data-open': openAt?.key === key ? '' : undefined, style: { '--i': order.indexOf(key) } as CSSProperties, className: cx(FIVE, 'opens', hanging && 'hung') })
  return (
    <div className="lead-in pt-3 pb-5 @2xl/lead:pt-4 @2xl/lead:pb-6 @5xl/lead:pt-5 @5xl/lead:pb-[26px]">
      <div ref={ref} className={GRID} style={wide(columns)}>
        <Sides />
        <ol ref={list} aria-label="各場比分" data-opened={openAt ? '' : undefined} className={cx(games, 'season-cols')} style={cols} onPointerLeave={(e) => { if (e.pointerType === 'mouse') go(null, 200) }}>
          {earlier && <li key="earlier" {...opens('earlier')}><EarlierColumn t={earlier} /></li>}
          {shown.map((s) => <li key={s.game.id} {...opens(s.game.id)}><GameColumn s={s} innings={innings} stars={starsOf?.(s) ?? []} /></li>)}
          {next && <li key="next" {...opens('next')}><NextColumn g={next} innings={innings} met={metOf?.(next)} today={today} /></li>}
        </ol>
        {sums && (
          <>
            <p className="sr-only">{`總分 ${whole.us} 比 ${whole.opp}，每場 ${each(whole.us, whole)} 比 ${each(whole.opp, whole)}`}</p>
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

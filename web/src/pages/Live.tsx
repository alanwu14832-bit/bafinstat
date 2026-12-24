import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { AnimatePresence } from 'framer-motion'
import { Maximize2, Minimize2 } from 'lucide-react'
import { BoxScore } from '../components/game/BoxScore'
import { AtBat, Duo } from '../components/live/AtBat'
import { cardRoom, WALL_FROM, type BoardSize } from '../components/live/boardSize'
import { dayText, BoardWaiting, IdleBoard } from '../components/live/IdleBoard'
import { PhotoCard } from '../components/live/PhotoCard'
import { PlayedBoard } from '../components/live/PlayedBoard'
import { useBoardSize, type BoardTeam } from '../components/live/ScoreBoard'
import { BarActions, BarButton } from '../components/layout/BarActions'
import { NoData, SlowNote } from '../components/layout/PageData'
import { Broadcast } from '../components/ui/Broadcast'
import { Card } from '../components/ui/Card'
import { Fig, FigureTable, NameCell } from '../components/ui/FigureTable'
import { OppMark } from '../components/ui/GameCard'
import { PushButton } from '../components/ui/PushButton'
import { useOutings } from '../components/ui/RestHint'
import { ScoringPlays } from '../components/ui/ScoringPlays'
import { Tabs } from '../components/ui/Tabs'
import { TeamLogo } from '../components/ui/TeamLogo'
import { TEAM } from '../config/team'
import { atBatOf, stateAt, theirPitcher, theirPitcherToday, type AtBat as AtBatData } from '../data/atBat'
import { heroOf, viewOf, type BoardView } from '../data/boardPlay'
import { liveBoxScore } from '../data/boxScore'
import { boardInning, buildFeed, hrCounts, liveSourceOf, oppStintRows, pitcherToday, upList } from '../data/broadcast'
import { playedGames } from '../data/filters'
import { withSideNames } from '../data/intrasquad'
import { currentHalfCard, halfCardKey, liveContext } from '../data/liveFacts'
import { liveRestHint, pitchesToday } from '../data/pitchRest'
import { TEAM_NAME } from '../data/seed'
import { kmhText, speedClass, speedFacts } from '../data/speeds'
import { ipDisplay, pitchingLines, summarizeGame } from '../data/stats'
import { canCoach, useAccess } from '../hooks/useAccess'
import { useArrival } from '../hooks/useArrival'
import { refreshLiveGames, useLiveGames } from '../hooks/useLiveGames'
import { usePrefersReducedMotion } from '../hooks/useMediaQuery'
import { agoText, useMinutesSince } from '../hooks/useMinutesSince'
import { usePlayerPhotos } from '../hooks/usePlayerPhotos'
import { useMoment, usePlays } from '../hooks/usePlays'
import { hhmm, localDate } from '../lib/dates'
import { isOffline } from '../lib/errorText'
import { cx } from '../lib/format'
import { usePageTitle } from '../lib/pageTitle'
import { liveSplit, offense, oppPitchCount, score, type RecordState } from '../record/model'
import { dueUp, halfPlayed, oppFrom, ourFrom } from '../record/upNext'
import { readsStarted, useDataStore } from '../store/data'

const POLL_MS = 5000
/** 全部／得分 of the 文字轉播, per viewer */
const FEED_FILTER_KEY = 'bafin.live.feedFilter'
/** 文字轉播｜Box Score, per viewer (every read and write may fail: private mode) */
type LivePanel = 'feed' | 'box'
const PANEL_KEY = 'bafin.live.panel'
const readPanel = (): LivePanel => { try { return localStorage.getItem(PANEL_KEY) === 'box' ? 'box' : 'feed' } catch { return 'feed' } }
const writePanel = (v: LivePanel) => { try { localStorage.setItem(PANEL_KEY, v) } catch { /* storage unavailable */ } }
const PANELS = [{ value: 'feed' as const, label: '文字轉播' }, { value: 'box' as const, label: 'Box Score' }]
/** minutes without a save after which the board says how old it is (a change of sides or a talk at the mound is shorter) */
const QUIET_MIN = 5

const readAgain = () => Promise.all([refreshLiveGames(), useDataStore.getState().loadCloud()])

/** Public live scoreboard. Reads the in-progress state the recorder's device keeps in sync (cloud), or this device's own draft. */
export function LivePage() {
  // (the shared list of games in progress with their recording states, read every 5 s while this page is open:
  // hooks/useLiveGames.ts)
  const { drafts, ids, loaded, known, error } = useLiveGames({ pollMs: POLL_MS, full: true })
  const base = useDataStore((s) => s.base)
  const at = useArrival()
  const live = drafts[0] ?? null
  // the last game played (with its rows: a game entered with nothing recorded is not one) and the next one on the schedule
  const lastFinal = useMemo(() => { const g = playedGames(base).slice(-1)[0]; return g ? summarizeGame(base, g, new Set()) : undefined }, [base])
  const today = localDate()
  const nextGame = useMemo(() => base.games.filter((g) => g.status === 'scheduled' && g.date >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))[0], [base.games, today])

  // nothing is said before it is known (2026-12-22: a first visit during a game read 「目前沒有進行中的比賽」 until the
  // list came): the list is on its way, or its first read brought only the ids and the recording itself is still coming
  // (…or a game has just left the list: it is over, and its rows are read again before the FINAL board is drawn from
  // them, 2026-12-23: with the live channel down the board ended on the score this device had read in the 3rd inning).
  // Any read started since then will do: the one asked for here may be the one that gets no answer
  const seen = useRef(ids), settle = useRef(0)
  const [since, setSince] = useState<number | null>(null)
  const onScreen = useDataStore((s) => s.cloud.read ?? 0)
  const settling = since !== null && onScreen <= since
  useLayoutEffect(() => {
    const gone = [...seen.current].some((id) => !ids.has(id))
    seen.current = ids
    if (!gone) return
    const mine = ++settle.current
    setSince(readsStarted())
    void Promise.resolve(useDataStore.getState().loadCloud()).finally(() => { if (settle.current === mine) setSince(null) })
  }, [ids])
  const waiting = !loaded || at === 'waiting' || settling || (ids.size > 0 && !error)
  const wall = useBigScreen(!!live)
  // the list itself could not be read: whether a game is on is not known (2026-12-23: it said 「目前沒有進行中的比賽」, and
  // a game being recorded stood there as FINAL). Read again by itself every 5 s
  const unread = !!error && (!known || ids.size > 0)
  if (!live) {
    return (
      <>
        <h1 className="sr-only">即時比分</h1>
        <BarActions><PushButton bar /></BarActions>
        {waiting ? <><BoardWaiting /><SlowNote /></> : at === 'failed' || unread ? <NoData again={readAgain} /> : <IdleBoard ds={base} next={nextGame} last={lastFinal} note={error && (isOffline(error) ? '網路不穩，會自動再讀。' : error)} />}
      </>
    )
  }

  // (`key`: another game taking the list over is another board, not the next play of this one)
  return <LiveBoard key={live.state.game.id} live={live} error={error} wall={wall} />
}

/** 大螢幕: the board alone, filling the screen (and the real full screen where the browser allows it). It stays open while the list goes over
 *  to another game, and closes once nothing is being played. */
interface BigScreen { big: boolean; open: () => void; close: () => void }
function useBigScreen(any: boolean): BigScreen {
  const [on, setOn] = useState(false), big = on && any
  const open = useCallback(() => { setOn(true); void document.documentElement.requestFullscreen?.().catch(() => undefined) }, [])
  const close = useCallback(() => { setOn(false); if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }, [])
  useEffect(() => { if (on && !any) close() }, [on, any, close])
  useEffect(() => {
    if (!big) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOn(false)
      // (離開大螢幕 is the only thing to press there: Tab walked on to the page behind the board)
      if (e.key === 'Tab') { e.preventDefault(); document.querySelector<HTMLElement>('[data-close-wall]')?.focus() }
    }
    const onFs = () => { if (!document.fullscreenElement) setOn(false) }
    window.addEventListener('keydown', onKey); document.addEventListener('fullscreenchange', onFs)
    // (the button that opened it gets the focus back, once the page is drawn again)
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs); window.setTimeout(() => document.querySelector<HTMLElement>('[data-open-wall] button')?.focus({ preventScroll: true })) }
  }, [big])
  return { big, open, close }
}

/** Under our pitcher, for 教練以上: 「再投 5 球就要多休一天」 near the next rest tier or the daily limit (2026-12-22: only the recorder saw
 *  it). `pc`: his pitches this game; another game that day counts too, as on 紀錄比賽. */
function RestWarn({ name, pc, game }: { name: string; pc: number; game: { id: string; date: string } }) {
  const other = pitchesToday(name, game.date, useOutings(), game.id)
  const { warn, tone } = liveRestHint(pc + other)
  if (!warn) return null
  return <p className={cx('font-medium', tone === 'critical' ? 'text-critical-text' : 'text-warning-text')}>{warn}{other ? `（今天共 ${pc + other} 球）` : ''}</p>
}

/** LIVE, which game, and how old what is on the board is. */
function BoardHead({ held, old, quiet, where, right, end }: { held: boolean; old: boolean; quiet: boolean; where: string; right: string; end?: ReactNode }) {
  return (
    <>
      <span className="figure shrink-0 inline-flex items-center gap-1.5 font-bold tracking-[0.06em]" style={{ color: held ? 'var(--board-ink)' : old ? 'color-mix(in srgb, var(--board-ink) 66%, transparent)' : '#f0655a' }}>
        {held ? '保留中' : <><span className="relative inline-flex size-2"><span className={cx('absolute inset-0 rounded-full', !old && !quiet && 'animate-ping motion-reduce:animate-none')} style={{ background: old ? 'transparent' : '#e0554a', opacity: 0.6 }} /><span className="relative size-2 rounded-full" style={{ background: old ? 'rgb(243 239 231 / 0.3)' : '#e0554a' }} /></span>LIVE</>}
      </span>
      {where && <span className="min-w-0 truncate">{where}</span>}
      <span className={cx('ml-auto shrink-0 whitespace-nowrap tabular-nums', old && 'font-bold')} style={old ? { color: 'var(--board-ink)' } : undefined} title={old ? '紀錄的裝置可能暫時沒有網路' : undefined}>{right}</span>
      {end}
    </>
  )
}

/** 今日投手: ours in the order they came in, then the one we face now. */
function Pitchers({ s, inPlay, opp }: { s: RecordState; inPlay: boolean; opp: string }) {
  const side = offense(s), lines = pitchingLines(s.pitching, [])
  const ours = [...new Set([...s.pitching.map((p) => p.pitcher), ...(side === 'opp' && s.pitcher ? [s.pitcher] : [])].filter(Boolean))].map((name) => {
    const l = lines.find((x) => x.name === name), on = side === 'opp' && name === s.pitcher
    return { name, on: on && inPlay, outs: l?.outs ?? 0, r: l?.r ?? 0, k: l?.k ?? 0, pc: pitcherToday(s.pitching, name, on ? liveSplit(s).current : 0, side === 'opp' ? s.priorPitchers : undefined).pc }
  })
  const max = speedFacts([...oppStintRows(s.batting, s.oppPitcher, s.oppPitcherFrom), ...(side === 'us' ? [{ pitches: s.pitches, speeds: s.speeds }] : [])]).max
  const them = theirPitcher(s, opp), named = !!s.oppPitcher?.name, now = <span className="ml-2 text-[14px] font-medium text-ink-2 whitespace-nowrap">投球中</span>
  return (
    <Card title="今日投手" still className="[grid-area:arms]">
      {ours.length ? (
        <FigureTable label="我隊今天的投手" rows={ours} rowKey={(r) => r.name} columns={[
          { key: 'name', head: <span className="sr-only">投手</span>, width: 42, align: 'left', cell: (r) => <span className="flex items-baseline"><NameCell name={r.name} />{r.on && now}</span> },
          { key: 'ip', head: '局數', width: 14, cell: (r) => <Fig lead>{ipDisplay(r.outs)}</Fig> }, { key: 'r', head: '失分', width: 13, cell: (r) => <Fig>{r.r}</Fig> },
          { key: 'k', head: '三振', width: 13, cell: (r) => <Fig>{r.k}</Fig> }, { key: 'pc', head: '用球數', width: 18, cell: (r) => <Fig>{r.pc}</Fig> },
        ]} />
      ) : <p className="pb-3 text-[14px] text-ink-2">我隊還沒有投手上場</p>}
      <div className="flex items-baseline justify-between gap-4 border-t border-border-strong pt-3 mt-0 text-[14px] leading-[1.5]">
        <p className="min-w-0"><span className="text-ink-2">{named ? `${opp} ` : ''}</span><span className="font-medium text-ink">{them}</span>{side === 'us' && inPlay && now}{oppStintRows(s.batting, s.oppPitcher, s.oppPitcherFrom).length > 0 && <span className="block text-ink-2">{theirPitcherToday(s)}</span>}</p>
        <p className="shrink-0 text-right"><span className="figure text-[17px] font-semibold text-ink">{oppPitchCount(s)}</span> 球{max !== null && <span className="block text-ink-2">最快 <b className={cx('font-semibold', speedClass(max) || 'text-ink')}>{kmhText(max)}</b></span>}</p>
      </div>
    </Card>
  )
}

/** The state of a plate appearance before its last pitch: what the page knows until the board has told how it ended. */
const beforeLast = (s: RecordState): RecordState => ({ ...s, pitches: s.pitches.slice(0, -1), speeds: s.speeds?.slice(0, Math.max(0, s.pitches.length - 1)), plays: s.plays?.filter((e) => e.at < s.pitches.length) })

/** The photo card's room on this screen, worked out as it rises (`key`) and kept while it stands: Safari's own bars come and go as the
 *  page is scrolled, and the card would jump with them. */
function useCardRoom(board: RefObject<HTMLElement | null>, s: BoardSize, big: boolean, key: string | undefined): { lift: number; seen: number } {
  const [room, setRoom] = useState({ lift: 0, seen: 0 })
  useLayoutEffect(() => {
    const el = board.current
    if (!key || !el) return
    const tabs = big ? 0 : document.querySelector<HTMLElement>('[data-bottom-nav]')?.offsetHeight ?? 0
    // (where the board's foot is with the page at its top: where the reader watches it)
    const foot = el.getBoundingClientRect().bottom + (big ? 0 : window.scrollY)
    setRoom(cardRoom(s, window.innerHeight - tabs - foot))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, s.w, s.layout, big, board])
  return room
}

/** The pinned score (phones, tablets): the board has scrolled away; a tap goes back to it. */
function PinnedScore({ view: { board: b }, teams, old, label, onClick }: { view: BoardView; teams: readonly [BoardTeam, BoardTeam]; /** 「N 分鐘前」, 「保留中」 */ old: string; label: string; onClick: () => void }) {
  return (
    <div className="side:hidden fixed inset-x-0 top-14 z-20 px-2 pt-2 pointer-events-none">
      <button type="button" onClick={onClick} aria-label={`${label}，回到計分板`} data-board
        className="glass-dark pointer-events-auto w-full grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-stretch h-14 rounded-[14px] overflow-hidden text-left cursor-pointer"
        style={{ '--glass-bg': 'var(--board)', color: 'var(--board-ink)' } as CSSProperties}>
        {teams.map((t, i) => (
          <span key={i} aria-hidden className="relative flex items-center gap-2 px-3 min-w-0">
            {t.mark(24)}
            {/* (the name only where it fits: below 420 px the marks say who is who) */}
            <span className="hidden min-[420px]:inline min-w-0 truncate font-display text-[14px] font-bold">{t.name}</span>
            <span className="figure ml-auto text-[28px] font-bold tabular-nums leading-none">{b.sides[i].runs}</span>
            {!b.over && !old && b.half === i && <span className="absolute inset-x-3 bottom-0 h-[3px] bg-[var(--board-lit)]" />}
          </span>
        ))}
        <span aria-hidden className="flex items-center gap-2.5 px-3 border-l text-[14px]" style={{ borderColor: 'rgb(243 239 231 / 0.16)' }}>
          {b.over ? '比賽結束' : (
            <>
              <span className="flex flex-col items-center gap-1">
                <span className="figure font-bold whitespace-nowrap"><span style={{ color: 'var(--board-lit)' }}>{b.half ? '▼' : '▲'}</span>{b.inning}</span>
                <span className="flex gap-1">{[0, 1].map((k) => <span key={k} className="size-1.5 rounded-full" style={{ background: k < b.outs ? '#e0554a' : 'rgb(243 239 231 / 0.2)' }} />)}</span>
              </span>
              {old ? <span className="font-medium whitespace-nowrap">{old}</span> : (
                <>
                  <svg width="34" height="28" viewBox="0 0 34 28">{([[26, 17, 1], [17, 8, 2], [8, 17, 3]] as const).map(([x, y, n]) => { const on = b.runners.some((r) => r.base === n); return <rect key={n} x={x - 4.6} y={y - 4.6} width="9.2" height="9.2" transform={`rotate(45 ${x} ${y})`} fill={on ? 'var(--board-lit)' : 'none'} stroke={on ? 'var(--board-lit)' : 'rgb(243 239 231 / 0.5)'} strokeWidth="1.4" /> })}</svg>
                  <span className="figure text-[17px] font-semibold tabular-nums">{b.balls}-{b.strikes}</span>
                </>
              )}
            </>
          )}
        </span>
      </button>
    </div>
  )
}

/** 大螢幕: the batter and the pitcher facing each other at the end of the board's last line. */
function WallDuo({ up, number, k }: { up: AtBatData; number?: string; k: number }) {
  const speed = (v: number | null) => (v === null ? '' : `　最快 ${v}`)
  const rows = up.pitching
    ? [{ name: up.other.who, line: up.other.facts }, { name: up.name || '投手', number, line: `投手　${up.figures[2]?.value ?? 0} 球${speed(up.fastest)}` }]
    : [{ name: up.name, number, line: up.today }, { name: up.other.who, line: `${up.other.label}　${up.other.facts}${speed(up.other.fastest)}` }]
  return <Duo rows={rows} k={k} />
}

/**
 * A game being recorded (2026-12-24, the approved art direction): the board across the page — the score, the bases, the line score, the
 * last play —, 本打席 hanging from it, then 文字轉播｜Box Score, 得分經過 and 今日投手. What has just happened is played on the board first
 * (hooks/usePlays); everything under it follows once it has been shown. 大螢幕 is the board alone, as large as the screen.
 */
function LiveBoard({ live, error, wall: { big, open: openBig, close: closeBig } }: { live: { state: RecordState; updatedAt: string; by?: string | null }; error: string | null; wall: BigScreen }) {
  const s = live.state, still = usePrefersReducedMotion()
  const base = useDataStore((st) => st.base), params = useDataStore((st) => st.params)
  const weTop = s.game.homeAway === '客', reg = s.game.innings ?? TEAM.innings
  const { photos } = usePlayerPhotos()
  const numbers = useMemo(() => new Map(base.roster.map((p) => [p.name, p.number] as const)), [base.roster])
  // 隊內賽: both sides are ours (「我隊」「對方」 read as their names; the team's mark would stand for either, so each has its own)
  const ourName = s.intra?.team ?? TEAM_NAME, theirName = s.game.opponent, intra = !!s.intra
  const teams = useMemo((): readonly [BoardTeam, BoardTeam] => {
    const us: BoardTeam = { name: ourName, mark: (size) => (intra ? <OppMark name={ourName} size={size} /> : <TeamLogo size={size} />) }, opp: BoardTeam = { name: theirName, mark: (size) => <OppMark name={theirName} size={size} /> }
    return weTop ? [us, opp] : [opp, us]
  }, [ourName, theirName, intra, weTop])

  // this season before today; the 文字轉播 of the whole game, both sides. The polled state is a new object every 5 s, so what is made
  // from it is made anew only after a save (`updatedAt`) or a change that shows.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ctx = useMemo(() => liveContext(base, s.game, params), [base, params, s.game.id, s.game.date, s.game.opponent, s.game.innings])
  const priorHr = useMemo(() => hrCounts([...ctx.battingBy.values()].flat()), [ctx])
  const view = useMemo(() => {
    const side = offense(s), inPlay = halfPlayed(s, score(s), reg)
    // (between halves the batting side's first three go on the new half's header)
    const fresh = s.outs === 0 && !s.pitches.length && !s.plays?.length && !(side === 'us' ? s.batting : s.pitching).some((r) => r.inning === s.inning)
    const leadoff = fresh && inPlay ? upList(side === 'us' ? ourFrom(s, s.slot, 3) : oppFrom(s, s.oppOrder, 3), { opp: side === 'opp' }) : ''
    const f = buildFeed({ homeAway: s.game.homeAway, opponent: s.game.opponent, batting: s.batting, pitching: s.pitching, subs: s.subs, priorHr: s.intra ? undefined : priorHr, ...(inPlay ? { live: liveSourceOf(s, leadoff) } : {}) })
    return viewOf(s, s.intra ? withSideNames(f, { us: s.intra.team, opp: s.game.opponent }) : f, { num: (n) => numbers.get(n) || undefined, regulation: reg })
  },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live.updatedAt, s.updatedAt, s.batting.length, s.pitching.length, s.pitches.length, s.plays?.length, s.subs?.length, s.inning, s.half, s.outs, priorHr, numbers, reg])

  // the score stays on a slim bar once the board has scrolled away under the top bar; nobody sees a play then, so none is played
  const boardRef = useRef<HTMLDivElement>(null)
  const [pinned, setPinned] = useState(false)
  useEffect(() => {
    const el = boardRef.current
    if (big || !el || typeof IntersectionObserver === 'undefined') { setPinned(false); return }
    const io = new IntersectionObserver(([e]) => setPinned(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-56px 0px 0px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [big])
  const plays = usePlays(view, still, pinned)
  const { shown, playing } = plays
  const risen = useMoment(playing, playing?.plan.card ?? null), told = useMoment(playing, playing?.plan.what ?? null)
  const hero = playing ? (risen ? playing.scene.hero : null) : heroOf(shown)

  // everything under the board stands on the moment it shows (a walk-off ends the game in the middle of a half: nobody bats after it)
  const now = shown.s, inPlay = !shown.board.over && halfPlayed(now, score(now), reg)
  // (how a plate appearance ended stands under its last pitch once the board has said it, that pitch as well)
  const up = useMemo(() => {
    const end = playing?.scene.ended, then = end ? stateAt(view.s, playing!.scene.key) : null
    if (then) return told ? atBatOf(then, ctx, { end: end!.what, names: { opp: theirName } }) : atBatOf(beforeLast(then), ctx, { names: { opp: theirName } })
    const item = shown.feed.at(-1)?.items.at(-1)
    return inPlay ? atBatOf(shown.s, ctx, { texts: item?.kind === 'live' ? item.plays : [], names: { opp: theirName } }) : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, playing?.scene, told, ctx, inPlay, theirName])
  const halfCard = useMemo(() => (inPlay && !intra ? currentHalfCard(now, ctx) : null), [ctx, inPlay, intra, halfCardKey(now)]) // eslint-disable-line react-hooks/exhaustive-deps
  const due = dueUp(now, score(now), reg), dueText = now.outs === 2 && due.length ? upList(due, { opp: !due[0].us }) : ''
  const access = useAccess()

  // Box Score (data/boxScore.ts): the same lines as the game page, from the draft's rows; only built while it is on the page
  const [panel, setPanel] = useState<LivePanel>(readPanel)
  const pickPanel = (v: LivePanel) => { setPanel(v); writePanel(v) }
  const box = useMemo(() => (big || panel === 'box' ? liveBoxScore(now, { inPlay, roster: base.roster, params }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [big, panel, shown, inPlay, base.roster, params])

  // the page's title and the one line read aloud tell the score at once: the score and the inning when a run scores or the sides change,
  // not every pitch and not what was there when the page opened
  const [top, bottom] = view.board.sides, overNow = view.board.over || !halfPlayed(s, score(s), reg)
  usePageTitle(`${top.runs}:${bottom.runs} ${teams[0].name} vs ${teams[1].name}｜即時比分`)
  const tells = `${overNow ? '比賽結束' : boardInning(s.inning, s.half)}，${teams[0].name} ${top.runs} 比 ${teams[1].name} ${bottom.runs}`
  const [said, setSaid] = useState('')
  const heard = useRef(tells)
  useEffect(() => { if (heard.current !== tells) { heard.current = tells; setSaid(tells) } }, [tells])

  // the recorder's last save: past five minutes the board says how old it is, and the light stops blinking (2026-12-22: with no signal at
  // the field it read 「LIVE」 the same after eleven minutes, or an hour). 保留比賽: put off to another day, so nobody is at bat and nobody's
  // connection is lost (2026-12-23)
  const quiet = useMinutesSince(live.updatedAt), held = !!s.suspended, old = !overNow && !held && quiet >= QUIET_MIN
  // (the day first: a phone cuts the line at its end, and 「…四強賽 11/3…」 read as another day)
  const where = [dayText(s.game.date).replace(/（.*/, ''), s.game.tournament, s.game.venue].filter(Boolean).join('　')
  const right = error ? '重新連線中…' : held ? '改天繼續' : old ? `${agoText(quiet)}更新` : `${hhmm(live.updatedAt)} 更新`

  const size = useBoardSize(boardRef, big), bases = up?.bases ?? '無人'
  const room = useCardRoom(boardRef, size, big, hero?.key)
  const head = (end?: ReactNode) => <BoardHead held={held} old={old} quiet={overNow} where={where} right={right} end={end} />
  const aloud = <div className="sr-only" aria-live="polite">{said}</div>
  const photoOf = (name?: string) => (name ? photos.get(name) : undefined), numberOf = (name?: string) => (name ? numbers.get(name) || undefined : undefined)
  const card = (wall?: { k: number; h: number }) => (
    <AnimatePresence initial={false}>
      {hero && <PhotoCard key={hero.key} hero={hero} photo={photoOf(hero.name)} number={numberOf(hero.name)} still={still} wall={wall} seen={room.seen} back={wall || room.lift ? (playing?.scene.to ?? shown.board).last.back : undefined} />}
    </AnimatePresence>
  )
  const boxScore = box && <BoxScore box={box} />
  // (大螢幕 on a screen large enough for it: the card is the board's own, over its lower half)
  const wall = big && size.wall >= WALL_FROM ? { k: size.wall, h: size.ls + size.line } : null
  const atBat = (
    <AtBat a={up} photo={photoOf(up?.name)} number={numberOf(up?.name)} over={inPlay ? undefined : '比賽結束，等待紀錄員確認'} card={halfCard} due={dueText} tall={!!hero} lift={wall ? 0 : room.lift}
      note={!big && up?.pitching && up.name && canCoach(access) ? <RestWarn name={up.name} pc={Number(up.figures[2]?.value ?? 0)} game={now.game} /> : undefined}>{card()}</AtBat>
  )

  if (big) {
    return (
      <div role="dialog" aria-modal="true" aria-label="即時比分大螢幕" data-bleed data-board-wall style={{ ['--wall-in' as string]: `${size.headP}px` }} className="fixed inset-0 z-[80] overflow-y-auto [scrollbar-width:none] bg-[var(--board)]">
        {aloud}
        <div ref={boardRef} className={wall ? 'h-full' : undefined}>
          <PlayedBoard plays={plays} alone={!!hero && !wall} s={size} teams={teams} bases={bases} style={{ minHeight: wall ? '100%' : undefined }}
            head={head(<button type="button" autoFocus data-close-wall onClick={closeBig} title="離開大螢幕（Esc）" className="tap-44 shrink-0 h-9 px-3 inline-flex items-center gap-1.5 rounded-[6px] font-bold cursor-pointer" style={{ color: 'var(--board-ink)', border: '1px solid rgb(243 239 231 / 0.3)' }}><Minimize2 className="size-4" />離開大螢幕</button>)}
            side={wall && up ? <WallDuo up={up} number={numberOf(up.name)} k={wall.k} /> : undefined}>
            {wall && <div className="absolute inset-x-0 bottom-0 pointer-events-none" style={{ height: wall.h }}>{card(wall)}</div>}
          </PlayedBoard>
          {!wall && atBat}
        </div>
        {boxScore && <div className="bg-bg p-4 md:p-10"><Card title="Box Score" still flush>{boxScore}</Card></div>}
      </div>
    )
  }

  const meta = [live.by && `紀錄 ${live.by}`, s.firstPitchAt && `${hhmm(s.firstPitchAt)} 開賽`].filter(Boolean).join('　')
  const tabs = <Tabs look="title" aria-label="看文字轉播或 Box Score" value={panel} onChange={pickPanel} items={PANELS} className="mb-2.5 md:mb-3.5 self-start" />
  return (
    <>
      <h1 className="sr-only">即時比分</h1>
      <BarActions><PushButton bar /><span data-open-wall className="contents"><BarButton icon={<Maximize2 />} label="大螢幕" onClick={openBig} /></span></BarActions>
      <div ref={boardRef} data-bleed className="scroll-mt-14">{aloud}<PlayedBoard plays={plays} alone={!!hero} s={size} teams={teams} bases={bases} head={head()} /></div>
      {pinned && <PinnedScore view={shown} teams={teams} old={held ? '保留中' : old ? agoText(quiet) : ''} label={`比分 ${tells}`} onClick={() => boardRef.current?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' })} />}
      <div className="@container/live">
        <div className="live-grid">
          {atBat}
          <div className="[grid-area:text] self-start min-w-0">
            {panel === 'feed' || !boxScore ? <Broadcast head={tabs} up={false} halves={shown.feed} weTop={weTop} storageKey={FEED_FILTER_KEY} innings={reg} quiet={old} theirs={intra ? theirName : undefined} />
              : <Card still label="Box Score" bodyClassName="!px-0 !pt-3 md:!pt-4 !pb-0"><div className="px-[var(--card-x)] flex">{tabs}</div>{boxScore}</Card>}
          </div>
          <ScoringPlays feed={shown.feed} weTop={weTop} className="[grid-area:runs] self-start" />
          <Pitchers s={now} inPlay={inPlay && !held} opp={theirName} />
        </div>
      </div>
      {meta && <p className="px-[var(--card-x)] text-[14px] text-ink-2">{meta}</p>}
    </>
  )
}

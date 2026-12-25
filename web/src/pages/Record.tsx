import { GameEditor } from '../components/ui/GameEditor'
import { SPEED_MAX, SPEED_MIN } from '../data/speeds'
import { applyLiveEdit } from '../record/liveEdit'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRightLeft, BedDouble, CloudDownload, Delete, Flag, Maximize2, Minimize2, PenLine, RefreshCw, Save, Type, X } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { PageLoading } from '../components/layout/PageData'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Checkbox, Field, Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { Tabs } from '../components/ui/Tabs'
import { CloudPanel } from '../components/ui/CloudPanel'
import { AuthDialog } from '../components/ui/AuthDialog'
import { BattingPlayByPlay, PitchingPlayByPlay, PitchPlays } from '../components/ui/PlayByPlay'
import { Toast, type ToastData } from '../components/ui/Toast'
import { dropCloudCache, useDataStore } from '../store/data'
import { deleteCloudDraft, fetchCloudGame, listCloudDrafts, saveCloudDraft, type CloudDraft } from '../data/supabase'
import { deviceTag, keepBase, keptBase, rereadSeen, seenAt, setSeen, type CloudRows } from '../record/oneDevice'
import { askCloud as askTheCloud, type CloudAnswer, type StaleDraft } from '../record/askCloud'
import { clearProgress, finishedEdit, leftOut, newsOf, numberNote, rowsOf, sendWaiting, waitFor } from '../record/sendWaiting'
import { clearSent, dropWaiting, findWaiting, numbersHere, progressLeft, putWaiting, useWaiting, type FinishForm, type WaitingGame } from '../record/waitingList'
import { WaitingGames } from '../record/WaitingGames'
import { OfflineReady } from '../record/OfflineReady'
import { errorText, isOffline, NO_NETWORK } from '../lib/errorText'
import { useKeepAwake } from '../hooks/useKeepAwake'
import { asWritten, cameFrom, mergeOutsideEdits, type CloudGame } from '../record/outsideEdits'
import { endMessage, pushNews, type PushSeen } from '../record/pushEvents'
import { sendPush } from '../lib/push'
import { useFilterOptions } from '../hooks/useStats'
import { TEAM_NAME } from '../data/seed'
import { activeNames, candidateNames, PlayerChips, PlayerSelect } from '../components/ui/PlayerSelect'
import { RosterSortToggle, useRosterSort } from '../components/ui/RosterSortToggle'
import { Badge } from '../components/ui/Badge'
import { Sheet } from '../components/ui/Sheet'
import { BOARD, PlateBadge } from '../components/ui/Scoreboard'
import { isPA, OPP_BATS_LABEL, pitchesByPitcher, POSITIONS, posNum, PRACTICE_PREFIX, type Game, type OutAt, type Registration } from '../data/types'
import { playedGames } from '../data/filters'
import { registrationByKey, registrationFor } from '../data/registrations'
import { gameLabel, scheduledGames } from '../data/schedule'
import { DAY_ROSTER_UNSUPPORTED } from '../data/gameRoster'
import { OPP_BATS_MIGRATION, RECORD_FIELDS_MIGRATION } from '../data/recordFields'
import { lastOppLineup, oppBatterNames, oppPitcherOptions } from '../data/opponents'
import { durationMinutes, formatDuration, isLongGame, LONG_GAME_NOTE } from '../data/gameTime'
import { addDays, hhmm, localDate } from '../lib/dates'
import { HoldPicker } from '../components/ui/HoldPicker'
import { holdCandidates, reliefEntries, runsByInning } from '../data/pitchingSituations'
import { FIELD_POSITIONS, resultErrorPos, UNKNOWN_FIELDER } from '../data/errors'
import { ErrorFielderPicker } from '../components/ui/ErrorFielderPicker'
import { cx } from '../lib/format'
import { setSpeed, setSpeedOn, speedAsked, canSwitchHomeAway, switchHomeAway,
  addError, addExtra, addPitch, balk, beyondDefault, BIP_RESULTS, missingBattedBall, missingBattedBallText, removeError, thirdOutRule, walkOffRunner, baseOutsFirst, courtesyRunner, liveBall, NO_BIP_OUT, OUT_HOW_LABEL, refreshPlan, outAtAsked, changePitcher, commitPA, count, defaultOutAt, defaultPlan, defaultRbi, liveSplit, endHalf, impliedResult, newGame, nextGameId, renumbered, offense, planProblems, planWarnings, runnerEvent, wildPitch, score, setOppOrder, reentryMode, setReentryMode, setSlot, subCandidates, substitute, toGameEdit, toggleEarned, undoPitch,
  addOppError, removeOppError, pinchHitOpp, oppPitchCount,
  correctOppPitcher, fieldersNow, finishTimes, oppBatterOf, oppStintStart, pinchRunOpp, reliefPitchers, setOppLineup, setOppNames, setOppPitcher, stampTimes,
  answerOppHand, needsOppBats, needsOppHand, oppBatsNow, setOppBats,
  intraPitcher, intraSub, otherSide, appeared, oppCycle, setOppSlots,
  type Base, type Dest, type LineupSlot, type PAPlan, type RecordState, type ReentryMode,
} from '../record/model'
import { LastOppLineupButton, OppBatsChips, OppLineupFields, OppLineupSheet, oppPitcherLabel, OppPitcherSheet, OppPitcherStrip } from '../record/OppParts'
import { describeChange } from '../record/summary'
import { reachedOn } from '../record/timeline'
import { earnedAll } from '../record/earned'
import { sideText } from '../data/intrasquad'
import { LiveBar, PracticeTag, RunnerSheet, SubSheet } from '../record/LiveParts'

import { DRAFT_KEY, draftText, isGone, keepFinish, markGone, parseDraft, PRACTICE_KEY, readDraft, readFinish, readOpenPlay, writeDraft, writeOpenPlay } from '../record/draft'
import { liveGameEnded } from '../hooks/useLiveGames'
import { forgetLiveGame } from '../data/liveGames'
import { earlierPAs } from '../record/history'
import { liveRestHint, md, mdWeek, pitchesToday, restStatus } from '../data/pitchRest'
import { RestHint, useOutings } from '../components/ui/RestHint'
import { ARCHIVE } from '../config/archive'
import { readLineup, toLineupSlots } from '../record/lineup'
import { TEAM } from '../config/team'
import { inferResult, type BallFacts } from '../record/infer'
import { ADV_HINT, AdvChoice, BallFirst, BattedBallPicker, chipBtn, ErrorByChips, NO_BATTED_BALL, OutAtChips, PitchPad, ResultChips, type ExtraBases } from '../record/widgets'
import { TiebreakCard, TiebreakSelects } from '../record/TiebreakCard'
import { gameOverNow } from '../record/upNext'
import { basesLabel, parseTiebreakBases, placeTiebreak, setTiebreakRule, skipTiebreak, tiebreakDue } from '../record/tiebreak'

// 打序人數: 9, or 7–12 in a 友誼賽 (players short, or everyone bats); the order turns over after the last one
const ORDER_SIZES = [7, 8, 9, 10, 11, 12].map((n) => ({ value: String(n), label: `${n} 棒` }))
const MAX_ORDER = 12
const padOrder = (ls: LineupSlot[]): LineupSlot[] => Array.from({ length: Math.max(MAX_ORDER, ls.length) }, (_, i) => ls[i] ?? { name: '', pos: '' })
/** How many batters a lineup brought in has: its filled slots when that is 7–12, else 9. */
const orderSize = (ls: LineupSlot[]) => { const n = ls.filter((l) => l.name.trim()).length; return n >= 7 && n <= MAX_ORDER ? n : 9 }
// 被換下的球員 (再上場): the three rules a game is played by
const REENTRY_OPTIONS: Array<{ value: ReentryMode; label: string }> = [
  { value: 'none', label: '不能再上場' },
  { value: 'college', label: '依大專規則（先發可回原棒次一次）' },
  { value: 'free', label: '自由替換（友誼賽：誰都可以再上場）' },
]

/** 突破僵局 on this device: the bases last picked ('12' / '2' / '123'), or 'off' for 不採用 */
const TIEBREAK_KEY = 'bafin.tiebreak.v1'
const TIEBREAK_BASES = ['12', '2', '123']
// two out: a double play cannot happen (the result would make four outs)
// results that cannot happen now: with two out no 雙殺 and no sacrifice, with the bases empty none of the three
// (model.resultProblems says the same if one comes up another way)
const NOT_NOW = new Set(['雙殺', '犧飛', '犧觸'])
// a sacrifice the batter is safe on: he reached on an error
const SAC_RESULTS = new Set(['犧觸', '犧飛'])
// results that are always grounders: their 軌跡 starts on 滾地
const GROUND_ONLY = new Set(['內滾', '犧觸'])
function readTiebreakPref(): { on: boolean; bases: string } {
  const team = TEAM.tiebreak || '12'
  try {
    const v = localStorage.getItem(TIEBREAK_KEY)
    if (v === 'off') return { on: false, bases: team }
    if (v && TIEBREAK_BASES.includes(v)) return { on: true, bases: v }
  } catch { /* storage unavailable */ }
  return { on: !!TEAM.tiebreak, bases: team }
}

/* ------------------------------------------------------------------ setup */
/**
 * What the setup screen holds, kept on this device while it is filled in: a phone that drops the page while the recorder
 * looks at another app (iOS reloads it on return) brings back the opponent, the lineup and the pitcher instead of a blank
 * form. Kept for the day it was filled in (and the schedule entry it was for); cleared once the game starts.
 */
export interface SetupSnap {
  savedAt: string; date: string; fromSchedule: string; applied: boolean; infoOpen: boolean; lineupOpen: boolean
  game: Game; lineup: LineupSlot[]; ourCount: number; pitcher: string; bench: string[]; reentry: boolean; reentryPick: ReentryMode | null
  oppLineup: string[]; oppSlots: number; tbOffset: number; tbBases: string
  intraOn: boolean; teamA: string; themLineup: LineupSlot[]; themCount: number; themPitcher: string
}
export const SETUP_KEY = 'bafin.record.setup.v1'
const setupKey = (practice: boolean) => (practice ? `${SETUP_KEY}.practice` : SETUP_KEY)
export function readSetup(practice: boolean, today: string, scheduleId: string | null): SetupSnap | null {
  try {
    const v = JSON.parse(localStorage.getItem(setupKey(practice)) ?? 'null') as SetupSnap | null
    // (another day's form, or a link to another schedule entry: start afresh)
    if (!v || v.date !== today || !v.game || !Array.isArray(v.lineup)) return null
    if (scheduleId && scheduleId !== v.fromSchedule) return null
    return v
  } catch { return null }
}
const writeSetup = (practice: boolean, v: SetupSnap | null) => { try { if (v) localStorage.setItem(setupKey(practice), JSON.stringify(v)); else localStorage.removeItem(setupKey(practice)) } catch { /* storage unavailable */ } }

function Setup({ onStart, taken = [], practice = false }: { /** false: it could not start (the form stays) */ onStart: (s: RecordState) => boolean; /** numbers of the games in progress in the cloud: one may have no plate appearance yet */ taken?: string[]; /** 練習紀錄: no schedule, a PRACTICE- id, never saved */ practice?: boolean }) {
  const base = useDataStore((s) => s.base)
  const registrations = useDataStore((s) => s.registrations)
  const opts = useFilterOptions()
  const today = localDate()
  const last = useMemo(() => playedGames(base).slice(-1)[0], [base])
  // (a practice never takes a schedule entry: its id must stay PRACTICE-…)
  // (nor is a game offered that is finished and waits on this device for a network)
  const { games: waiting } = useWaiting()
  const scheduled = useMemo(() => (practice ? [] : scheduledGames(base.games).filter((g) => !waiting.some((w) => w.state.game.id === g.id))), [base.games, practice, waiting])
  // the lineup drawn up on the 先發陣容 page, read first: the game it was drawn up for is the default game
  const stored = useMemo(() => readLineup(), [])
  // ?game= (賽程's 去紀錄, 先發陣容's 帶到紀錄比賽) picks that entry; then the lineup's own game; otherwise the next one coming up
  const [params] = useSearchParams()
  const initial = scheduled.find((g) => g.id === params.get('game')) ?? scheduled.find((g) => g.id === stored?.gameId) ?? scheduled.find((g) => g.date >= today)
  // the form as it was left on this device (the page reloaded while filling it in): every field starts from it
  const [back] = useState(() => { const f = readSetup(practice, today, params.get('game')); return f && waiting.some((w) => w.state.game.id === f.game.id) ? null : f })
  const [fromSchedule, setFromSchedule] = useState<string>(() => back ? back.fromSchedule : initial?.id ?? '')
  // a lineup drawn up for another game (or one already played) is not carried into this one: last week's bench would leak in
  const [applied, setApplied] = useState(() => back ? back.applied : !!stored && (!stored.gameId || stored.gameId === initial?.id))
  const saved = applied && stored?.order.some(Boolean) ? stored : null
  // brought in from the schedule / the 先發陣容 page: a summary first, 修改 opens the fields
  const [infoOpen, setInfoOpen] = useState(() => back ? back.infoOpen : !initial)
  const [lineupOpen, setLineupOpen] = useState(() => back ? back.lineupOpen : !saved)
  // a lineup drawn up for a 報名名單 whose game is not on the schedule yet: start with that tournament, so the same list applies
  const lineupReg = !initial && applied ? registrationByKey(registrations, stored?.regKey) : undefined
  const [game, setGame] = useState<Game>(() => { if (back) return back.game; const s = initial; return s ? { ...s, recorder: '' } : practice ? { id: '', date: today, tournament: '練習', opponent: '練習對手', homeAway: '主', innings: TEAM.innings, recorder: '' } : { id: '', date: today, tournament: lineupReg?.tournament ?? last?.tournament ?? '友誼賽', opponent: '', homeAway: '主', venue: last?.venue ?? '', innings: TEAM.innings, recorder: '' } })
  const [lineup, setLineup] = useState<LineupSlot[]>(() => {
    if (back) return padOrder(back.lineup)
    if (saved) return padOrder(toLineupSlots(saved))
    const slots: LineupSlot[] = padOrder([])
    if (last) for (const p of base.batting.filter((b) => b.gameId === last.id)) { const i = (p.order ?? 0) - 1; if (i >= 0 && i < MAX_ORDER && !slots[i].name) slots[i] = { name: p.batter, pos: p.pos ?? '' } }
    return slots
  })
  // 打序人數 (7–12): how many of the slots above are shown and must be filled
  const [ourCount, setOurCount] = useState(() => back?.ourCount ?? orderSize(lineup))
  const [pitcher, setPitcher] = useState(() => back ? back.pitcher : saved?.field.P || (last ? base.pitching.find((p) => p.gameId === last.id)?.pitcher ?? '' : ''))
  const [bench, setBench] = useState<string[]>(() => back ? back.bench : (applied && stored ? stored.bench : []))
  const [reentry, setAllowReentry] = useState(() => back ? back.reentry : (applied && stored ? stored.reentry : false))
  // 被換下的球員: picked here, else 自由替換 for a 友誼賽 (杯賽 has 友誼) and the lineup's 允許再上場 (the college rule)
  const [reentryPick, setReentryPick] = useState<ReentryMode | null>(() => back?.reentryPick ?? null)
  // 記對方打者姓名: off unless this device ticked it last time
  const [oppNames, setOppNamesOn] = useState(() => { try { return localStorage.getItem(OPP_NAMES_KEY) === '1' } catch { return false } })
  // 紀錄球速 (ours / theirs): off unless this device turned it on last time
  const [speedOn, setSpeedOnPref] = useState<{ us: boolean; opp: boolean }>(() => { try { const v = JSON.parse(localStorage.getItem(SPEED_KEY) ?? '{}'); return { us: !!v.us, opp: !!v.opp } } catch { return { us: false, opp: false } } })
  const toggleSpeed = (side: 'us' | 'opp', on: boolean) => { const v = { ...speedOn, [side]: on }; setSpeedOnPref(v); try { localStorage.setItem(SPEED_KEY, JSON.stringify(v)) } catch { /* storage unavailable */ } }
  const toggleOppNames = (on: boolean) => { setOppNamesOn(on); try { localStorage.setItem(OPP_NAMES_KEY, on ? '1' : '0') } catch { /* storage unavailable */ } }
  const [oppLineup, setOppLineupNames] = useState<string[]>(() => back?.oppLineup ?? Array(9).fill(''))
  const oppNameList = useMemo(() => oppBatterNames(base, game.opponent), [base, game.opponent])
  const lastOpp = useMemo(() => lastOppLineup(base, game.opponent), [base, game.opponent])
  // 突破僵局: from the inning after 預定局數 (+1 … +3, follows 預定局數), or 不採用; the bases (and 不採用) are remembered
  const [tbPref] = useState(readTiebreakPref)
  const [tbOffset, setTbOffset] = useState(() => back?.tbOffset ?? (tbPref.on ? 1 : 0))
  const [tbBases, setTbBases] = useState(() => back?.tbBases ?? tbPref.bases)
  const innings = game.innings ?? TEAM.innings
  const setTiebreak = (from: number | null, bases: string) => {
    setTbOffset(from === null ? 0 : from - innings)
    setTbBases(bases)
    try { localStorage.setItem(TIEBREAK_KEY, from === null ? 'off' : bases) } catch { /* storage unavailable */ }
  }
  const tiebreakRule = tbOffset ? { from: innings + tbOffset, bases: parseTiebreakBases(tbBases) } : null
  const pickSchedule = (id: string) => {
    setFromSchedule(id)
    const s = scheduled.find((g) => g.id === id)
    if (s) setGame({ ...s, recorder: game.recorder }); else { setGame((g) => ({ ...g, id: '', status: undefined })); setInfoOpen(true) }
    // switching away from the lineup's own game drops what it carried (its bench and re-entry belong to that game)
    if (applied && stored?.gameId && stored.gameId !== id) { setBench([]); setAllowReentry(false); setApplied(false) }
    // picking the game the 先發陣容 lineup was drawn up for brings it in now
    if (!applied && stored?.gameId && stored.gameId === id) {
      if (stored.order.some(Boolean)) { const ls = toLineupSlots(stored); setLineup(padOrder(ls)); setOurCount(orderSize(ls)); if (stored.field.P) setPitcher(stored.field.P) }
      setBench(stored.bench); setAllowReentry(stored.reentry); setApplied(true)
    }
  }
  const lineupGame = stored?.gameId ? base.games.find((g) => g.id === stored.gameId) : undefined
  const lineupNote = !applied && stored?.gameId ? `先發陣容頁的陣容是給 ${lineupGame ? `${lineupGame.date} vs ${lineupGame.opponent}` : stored.gameId} 那場的，這場沒有帶入` : null
  // candidates follow the game being set up: its year + tournament's 報名名單 when there is one (the recorder can widen it)
  const reg = useMemo(() => registrationFor(registrations, game), [registrations, game])
  const listed = !!reg?.players.length
  const [everyone, setEveryone] = useState(false)
  const sortMode = useRosterSort()
  const names = useMemo(() => candidateNames(base.roster, everyone ? undefined : reg, sortMode), [base.roster, reg, everyone, sortMode])
  const shown = useMemo(() => lineup.slice(0, ourCount), [lineup, ourCount])
  const inLineup = useMemo(() => new Set(shown.map((l) => l.name).filter(Boolean)), [shown])
  const starting = useMemo(() => new Set([...inLineup, pitcher]), [inLineup, pitcher])
  const benchNames = useMemo(() => {
    const active = activeNames(base.roster)
    return [...new Set([...names.filter((n) => active.has(n)), ...bench])].filter((n) => !starting.has(n))
  }, [names, base.roster, bench, starting])
  const benchCount = bench.filter((n) => !starting.has(n)).length
  // like 先發陣容: a bench player picked into the lineup is marked, and leaves the bench when the game starts
  const benchTag = (n: string) => (bench.includes(n) && !starting.has(n) ? '（板凳）' : undefined)
  const [error, setError] = useState<string | null>(null)
  const g = <K extends keyof Game>(k: K, v: Game[K]) => setGame((s) => ({ ...s, [k]: v }))
  // 隊內賽: both sides are our players — the first side is the lineup above (its name `teamA`), the second one is the
  // opponent (game.opponent) with its own lineup and pitcher; both may bring players back (data/intrasquad.ts)
  // 對方打序: 9 batters, or 7–12 in a 友誼賽 (their order then turns over after the last one)
  const [oppSlots, setOppSlotsN] = useState(() => back?.oppSlots ?? 9)
  const reMode: ReentryMode = reentryPick ?? (/友誼/.test(game.tournament) ? 'free' : reentry ? 'college' : 'none')
  const [intraOn, setIntraOn] = useState(() => back?.intraOn ?? false)
  const [teamA, setTeamA] = useState(() => back?.teamA ?? '紅隊')
  const [themLineup, setThemLineup] = useState<LineupSlot[]>(() => padOrder(back?.themLineup ?? []))
  const [themCount, setThemCount] = useState(() => back?.themCount ?? 9)
  const themShown = useMemo(() => themLineup.slice(0, themCount), [themLineup, themCount])
  const [themPitcher, setThemPitcher] = useState(() => back?.themPitcher ?? '')
  // every change is kept on this device until the game starts
  useEffect(() => {
    writeSetup(practice, { savedAt: new Date().toISOString(), date: today, fromSchedule, applied, infoOpen, lineupOpen, game, lineup, ourCount, pitcher, bench, reentry, reentryPick, oppLineup, oppSlots, tbOffset, tbBases, intraOn, teamA, themLineup, themCount, themPitcher })
  }, [practice, today, fromSchedule, applied, infoOpen, lineupOpen, game, lineup, ourCount, pitcher, bench, reentry, reentryPick, oppLineup, oppSlots, tbOffset, tbBases, intraOn, teamA, themLineup, themCount, themPitcher])
  const theirNames = useMemo(() => new Set([...themShown.map((l) => l.name), themPitcher].filter(Boolean)), [themShown, themPitcher])
  const ourNames = useMemo(() => new Set([...starting, ...bench].filter(Boolean)), [starting, bench])
  const pickIntra = (on: boolean) => {
    setIntraOn(on)
    setGame((x) => (on ? { ...x, opponent: x.opponent.trim() && x.opponent !== '練習對手' ? x.opponent : '白隊', tournament: '隊內賽' } : { ...x, opponent: x.opponent === '白隊' ? '' : x.opponent, tournament: x.tournament === '隊內賽' ? last?.tournament ?? '友誼賽' : x.tournament }))
  }
  // 投手休息表: is the starter rested enough on this game's date (a scheduled game ahead is right too); a reminder only
  const starterRest = (
    <div className="flex flex-col gap-1 sm:self-center">
      {pitcher.trim() && <RestHint name={pitcher.trim()} asOf={game.date || today} excludeGameId={game.id || undefined} />}
      <Link to="/pitching/rest" className="self-start inline-flex items-center min-h-9 pointer-fine:min-h-7 text-[12px] text-ink-2 hover:text-ink underline underline-offset-2">看投手休息表</Link>
    </div>
  )
  // (隊內賽: each side offers only the players the other one has not picked)
  const ourPick = intraOn ? names.filter((n) => !theirNames.has(n)) : names
  const theirPick = names.filter((n) => !ourNames.has(n))
  // every slot of the 打序人數 picked is filled (a different number of batters: change 打序人數)
  const orderProblem = (ls: LineupSlot[], who = '') => {
    const missing = ls.findIndex((l) => !l.name.trim())
    return missing >= 0 ? `${who}第 ${missing + 1} 棒還沒填：打序選了 ${ls.length} 棒，每一棒都要填（人數不一樣就改「打序人數」）` : null
  }
  const start = () => {
    if (!game.opponent.trim()) { setError(intraOn ? '請填第二隊的隊名' : '請填對手'); setInfoOpen(true); return }
    if (intraOn) {
      if (!teamA.trim() || teamA.trim() === game.opponent.trim()) { setError('兩隊要有不同的隊名'); setInfoOpen(true); return }
      const theirs = orderProblem(themShown, game.opponent.trim())
      if (theirs) { setError(theirs); return }
      if (!themPitcher.trim()) { setError(`請填${game.opponent.trim()}的先發投手`); return }
      const both = [...theirNames].find((n) => ourNames.has(n))
      if (both) { setError(`${both} 兩隊都有，一個人只能在一隊`); return }
    }
    const ours = orderProblem(shown, intraOn ? teamA.trim() : '')
    if (ours) { setError(ours); setLineupOpen(true); return }
    if (!pitcher.trim()) { setError('請填先發投手'); setLineupOpen(true); return }
    // a scheduled game keeps its id (the schedule entry turns into the record); otherwise a new id
    const id = practice ? `${PRACTICE_PREFIX}${game.date.replace(/-/g, '')}` : fromSchedule && game.id === fromSchedule ? game.id : nextGameId(game.date, [...base.games.map((x) => x.id), ...numbersHere(), ...taken])
    const slots = shown.map((l) => ({ name: l.name.trim(), pos: l.pos }))
    // Setup may have promoted a bench player: the bench is whoever is left over
    const sp = pitcher.trim()
    // (隊內賽: every player's 左右打 / 左右投 from the roster, so the recorder is asked only about the unknown ones)
    const bats = Object.fromEntries(base.roster.flatMap((x) => (x.bats === 'L' || x.bats === 'R' ? [[x.name, x.bats]] : [])))
    const throws = Object.fromEntries(base.roster.flatMap((x) => (x.throws === 'L' || x.throws === 'R' ? [[x.name, x.throws]] : [])))
    const intra = intraOn ? { intra: { team: teamA.trim(), lineup: themShown.map((l) => ({ name: l.name.trim(), pos: l.pos })), pitcher: themPitcher.trim(), bats, throws } } : {}
    const s = newGame({ ...game, id, status: undefined, opponent: game.opponent.trim(), tournament: game.tournament.trim() || '未分類', venue: game.venue || undefined, recorder: game.recorder || undefined }, slots, sp, { bench: bench.filter((n) => n !== sp && !slots.some((l) => l.name === n)), reentry: intraOn || reMode !== 'none', freeReentry: intraOn || reMode === 'free', ...(oppNames && !intraOn ? { oppNames: true, oppLineup: oppLineup.slice(0, oppSlots) } : {}), tiebreak: tiebreakRule, ...(!intraOn && oppSlots !== 9 ? { oppSlots } : {}), ...intra })
    const withSpeed = speedOn.us || speedOn.opp ? { ...s, speedOn: { ...speedOn } } : s
    // (the form is done with: the next game starts from a fresh one)
    if (onStart(practice ? { ...withSpeed, practice: true } : { ...withSpeed, planned: id === fromSchedule })) writeSetup(practice, null)
  }
  const startRow = (
    <div className="mt-4 pt-4 border-t border-border flex flex-col gap-2 sm:items-end">
      {error && <span className="text-[13px] text-critical-text">{error}</span>}
      <Button variant="primary" size="lg" onClick={start} className="w-full sm:w-auto">{practice ? '開始練習' : '開始紀錄'}</Button>
    </div>
  )
  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 md:gap-5 items-start">
      <Card className="xl:col-span-2" title="比賽資訊" subtitle={infoOpen ? '比賽ID 會依日期自動編號' : '已從賽程帶入'}>
        {!practice && (
          <div className="inline-flex self-start rounded-[var(--radius-sm)] bg-surface-2 p-0.5 mb-3" role="tablist" aria-label="比賽類型">
            {([[false, '一般比賽'], [true, '隊內賽']] as const).map(([on, label]) => (
              <button key={label} role="tab" type="button" aria-selected={intraOn === on} onClick={() => pickIntra(on)} className={cx('h-9 px-4 rounded-[6px] text-[13px] font-medium cursor-pointer', intraOn === on ? 'bg-surface text-ink shadow-[var(--shadow-card)]' : 'text-ink-2 hover:text-ink')}>{label}</button>
            ))}
          </div>
        )}
        {intraOn && <p className="text-[12px] text-muted -mt-1 mb-3">兩隊都是自己人：每個打席同時算給打者和投手。隊內賽不算進球隊戰績，打擊、投球頁預設也不算，篩選選「含隊內賽」才會算進去。</p>}
        <datalist id="rec-tournaments">{opts.tournamentNames.map((t) => <option key={t} value={t} />)}</datalist>
        <datalist id="rec-opponents">{opts.opponents.map((t) => <option key={t} value={t} />)}</datalist>
        {!infoOpen ? (
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 flex flex-col gap-1">
              <div className="text-[16px] font-semibold text-ink tnum">{game.date}{game.time ? ` ${game.time}` : ''}・{intraOn ? `隊內賽 ${teamA} vs ${game.opponent || '（未填）'}` : `vs ${game.opponent || '（未填對手）'}`}</div>
              <div className="text-[13px] text-ink-2">{[game.tournament, game.homeAway === '主' ? '主場（對方先攻）' : '客場（我隊先攻）', game.venue, `${game.innings ?? TEAM.innings} 局`, tiebreakRule ? `延長第 ${tiebreakRule.from} 局起突破僵局（${basesLabel(tiebreakRule.bases)}）` : ''].filter(Boolean).join('・')}</div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setInfoOpen(true)} className="shrink-0 -mt-1">修改</Button>
          </div>
        ) : <>
        {scheduled.length > 0 && <Field label="從賽程帶入" className="mb-3"><Select value={fromSchedule} onChange={(e) => pickSchedule(e.target.value)} className="w-full" options={[{ value: '', label: '不用，手動填' }, ...scheduled.map((g) => ({ value: g.id, label: gameLabel(g) }))]} /></Field>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="日期"><Input type="date" value={game.date} onChange={(e) => g('date', e.target.value)} className="tnum" /></Field>
          <Field label="時間"><Input type="time" value={game.time ?? ''} onChange={(e) => g('time', e.target.value || undefined)} className="tnum" /></Field>
          <Field label="杯賽"><Input list="rec-tournaments" value={game.tournament} onChange={(e) => g('tournament', e.target.value)} /></Field>
          {intraOn ? <>
            <Field label="第一隊隊名"><Input value={teamA} onChange={(e) => setTeamA(e.target.value)} maxLength={20} placeholder="必填" /></Field>
            <Field label="第二隊隊名"><Input value={game.opponent} onChange={(e) => g('opponent', e.target.value)} maxLength={20} placeholder="必填" /></Field>
            <Field label="先後攻"><Select value={game.homeAway} onChange={(e) => g('homeAway', e.target.value as Game['homeAway'])} options={[{ value: '客', label: `${teamA || '第一隊'}先攻` }, { value: '主', label: `${game.opponent || '第二隊'}先攻` }]} className="w-full" /></Field>
          </> : <>
          <Field label="對手"><Input list="rec-opponents" value={game.opponent} onChange={(e) => g('opponent', e.target.value)} placeholder="必填" /></Field>
          <Field label="主客"><Select value={game.homeAway} onChange={(e) => g('homeAway', e.target.value as Game['homeAway'])} options={[{ value: '主', label: '主場（對方先攻）' }, { value: '客', label: '客場（我隊先攻）' }]} className="w-full" /></Field>
          <Field label="對方打序人數"><Select aria-label="對方打序" value={String(oppSlots)} onChange={(e) => setOppSlotsN(Number(e.target.value))} options={ORDER_SIZES} className="w-full" /></Field>
          </>}
          <Field label="預定局數">{/* a list, not a number box: clearing the box to type 7 snapped back to the team's default (9) */}
            <Select aria-label="預定局數" value={String(game.innings ?? TEAM.innings)} onChange={(e) => g('innings', Number(e.target.value))} options={INNINGS_CHOICES} className="w-full" /></Field>
          <TiebreakSelects idPrefix="setup" innings={innings} from={tiebreakRule?.from ?? null} bases={tbBases} onChange={setTiebreak} />
          <Field label="場地"><Input value={game.venue ?? ''} onChange={(e) => g('venue', e.target.value)} /></Field>
          <Field label="紀錄者"><Input value={game.recorder ?? ''} onChange={(e) => g('recorder', e.target.value)} /></Field>
        </div>
        </>}
        {/* 紀錄球速: a number pad after every pitch (ours, theirs, or both) */}
        <div className="mt-4 pt-4 border-t border-border flex flex-col gap-1">
          <div className="flex items-center gap-x-5 gap-y-1 flex-wrap">
            <Checkbox className="min-h-9 pointer-fine:min-h-7" label="紀錄我隊投手球速" checked={speedOn.us} onChange={(on) => toggleSpeed('us', on)} />
            <Checkbox className="min-h-9 pointer-fine:min-h-7" label="紀錄對方投手球速" checked={speedOn.opp} onChange={(on) => toggleSpeed('opp', on)} />
          </div>
          <p className="text-[12px] text-muted">勾了之後，每按一球的結果就會跳出數字鍵盤輸入球速（公里），沒測到可以跳過；比賽中也能隨時開關</p>
        </div>
        {/* 記對方打者姓名: shown folded or open (隊內賽: the second side's lineup has its own card) */}
        {!intraOn && <div className="mt-4 pt-4 border-t border-border flex flex-col gap-2">
          <Checkbox className="min-h-9 pointer-fine:min-h-7" label="記對方打者姓名（選填）" checked={oppNames} onChange={toggleOppNames} />
          <p className="text-[12px] text-muted -mt-1">不勾就只記對方第幾棒，和現在一樣；勾了可以先填對方打序，也可以比賽中再填</p>
          {oppNames && <>
            {lastOpp && game.opponent.trim() && <LastOppLineupButton opponent={game.opponent.trim()} date={lastOpp.date} onClick={() => setOppLineupNames(lastOpp.names)} />}
            <OppLineupFields value={oppLineup} onChange={setOppLineupNames} names={oppNameList} idPrefix="setup-opp" cols="sm:grid-cols-3 xl:grid-cols-2" count={oppSlots} />
            <p className="text-[12px] text-muted">現在不填也可以</p>
          </>}
        </div>}
      </Card>
      <Card className="xl:col-span-3" title={intraOn ? `${teamA || '第一隊'}先發打序與守位` : '先發打序與守位'} action={<RosterSortToggle />} subtitle={<>{[lineupNote, saved ? (lineupOpen ? '已帶入「先發陣容」頁排好的陣容，可直接修改' : '已帶入「先發陣容」頁排好的陣容') : last ? `已帶入上一場（${last.date} vs ${last.opponent}）的打序，可直接修改` : '選打序人數和先發打序'].filter(Boolean).map((t) => <span key={t} className="block">{t}</span>)}</>}
>
        {/* also decides who the bench chips offer, so it stays when the lineup is folded */}
        {listed && <RegistrationHint reg={reg!} everyone={everyone} onToggle={() => setEveryone(!everyone)} className="mb-3" />}
        {!lineupOpen ? (
          <div className="flex flex-col gap-3">
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5">
              {shown.map((l, i) => l.name ? (
                <li key={i} className="flex items-center gap-2 text-[14px] min-w-0">
                  <PlateBadge size={24}>{i + 1}</PlateBadge>
                  <span className="font-medium text-ink truncate">{l.name}</span>
                  <span className="text-[12px] text-muted">{l.pos}</span>
                </li>
              ) : null)}
            </ol>
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-ink-2 min-w-0 flex-1">先發投手 <span className="font-medium text-ink">{pitcher || '—'}</span></span>
              <Button variant="ghost" size="sm" onClick={() => setLineupOpen(true)} className="shrink-0">修改打序</Button>
            </div>
            {starterRest}
          </div>
        ) : <>
        <div className="mb-3 flex items-center gap-3 flex-wrap">
          <Field label="打序人數"><Select aria-label="打序人數" value={String(ourCount)} onChange={(e) => setOurCount(Number(e.target.value))} options={ORDER_SIZES} className="w-[110px]" /></Field>
          <p className="text-[12px] text-muted min-w-0 flex-1">一般是 9 棒；友誼賽人數不夠或大家都要打時可以選 7–12 棒，打序就照這個人數輪</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
          {shown.map((l, i) => (
            <div key={i} className="flex items-center gap-2">
              <PlateBadge size={28} active={!!l.name}>{i + 1}</PlateBadge>
              <PlayerSelect aria-label={`第 ${i + 1} 棒`} value={l.name} onChange={(v) => setLineup((ls) => ls.map((x, k) => (k === i ? { ...x, name: v } : x)))} names={ourPick} taken={inLineup} tag={benchTag} placeholder="球員" className="flex-1 min-w-0" />
              <Select aria-label={`第 ${i + 1} 棒守位`} value={l.pos} onChange={(e) => setLineup((ls) => ls.map((x, k) => (k === i ? { ...x, pos: e.target.value } : x)))} options={[{ value: '', label: '守位' }, ...POSITIONS.map((p) => ({ value: p, label: posNum(p) }))]} className="w-[92px]" />
            </div>
          ))}
        </div>
        <div className="mt-4 pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <Field label="先發投手"><PlayerSelect value={pitcher} onChange={setPitcher} names={ourPick} tag={benchTag} placeholder="必填" className="w-full" /></Field>
          {starterRest}
        </div>
        </>}
        <div className="mt-4 pt-4 border-t border-border">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="text-[13px] font-medium text-ink">板凳（今天有到）</span>
            <Badge variant={benchCount ? 'neutral' : 'outline'}>{benchCount} 人</Badge>
            <div className="ml-auto flex items-center gap-1"><Button variant="ghost" size="sm" onClick={() => setBench((b) => [...new Set([...b, ...benchNames])])}>全選</Button><Button variant="ghost" size="sm" onClick={() => setBench([])}>清除</Button></div>
          </div>
          <p className="text-[12px] text-muted mb-2">先發以外、今天到場可以上場的人；換人時會優先列出</p>
          <PlayerChips names={intraOn ? benchNames.filter((n) => !theirNames.has(n)) : benchNames} selected={bench} onToggle={(n) => setBench((b) => (b.includes(n) ? b.filter((x) => x !== n) : [...b, n]))} empty="先發以外沒有其他現役球員" />
          {intraOn ? <p className="mt-3 text-[12px] text-muted">隊內賽兩隊都可以自由替換，被換下的人也可以再上場</p>
            : <div className="mt-3"><Field label="被換下的球員"><Select aria-label="被換下的球員" value={reMode} onChange={(e) => setReentryPick(e.target.value as ReentryMode)} options={REENTRY_OPTIONS} className="w-full sm:w-auto" /></Field></div>}
        </div>
        {!intraOn && startRow}
      </Card>
      {intraOn && (
        <Card className="xl:col-span-3 xl:col-start-3" title={`${game.opponent || '第二隊'}先發打序與守位`} subtitle={`和${teamA || '第一隊'}一樣選打序人數、先發與先發投手；同一個人只能在一隊`}>
          <div className="mb-3"><Field label={`${game.opponent || '第二隊'}打序人數`}><Select aria-label={`${game.opponent || '第二隊'}打序人數`} value={String(themCount)} onChange={(e) => setThemCount(Number(e.target.value))} options={ORDER_SIZES} className="w-[110px]" /></Field></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
            {themShown.map((l, i) => (
              <div key={i} className="flex items-center gap-2">
                <PlateBadge size={28} active={!!l.name}>{i + 1}</PlateBadge>
                <PlayerSelect aria-label={`${game.opponent || '第二隊'}第 ${i + 1} 棒`} value={l.name} onChange={(v) => setThemLineup((ls) => ls.map((x, k) => (k === i ? { ...x, name: v } : x)))} names={theirPick} taken={theirNames} placeholder="球員" className="flex-1 min-w-0" />
                <Select aria-label={`${game.opponent || '第二隊'}第 ${i + 1} 棒守位`} value={l.pos} onChange={(e) => setThemLineup((ls) => ls.map((x, k) => (k === i ? { ...x, pos: e.target.value } : x)))} options={[{ value: '', label: '守位' }, ...POSITIONS.map((p) => ({ value: p, label: posNum(p) }))]} className="w-[92px]" />
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <Field label={`${game.opponent || '第二隊'}先發投手`}><PlayerSelect value={themPitcher} onChange={setThemPitcher} names={theirPick} placeholder="必填" className="w-full" /></Field>
          </div>
          {startRow}
        </Card>
      )}
    </div>
  )
}

/** Which names the dropdowns offer when the game has a 報名名單, with a way out when someone is missing from it. */
function RegistrationHint({ reg, everyone, onToggle, className }: { reg: Registration; everyone: boolean; onToggle: () => void; className?: string }) {
  return (
    <div className={cx('text-[12px] text-muted flex items-center gap-x-2 gap-y-1 flex-wrap', className)}>
      <span>{everyone ? '列出全隊（不限報名名單）' : `依「${reg.season} ${reg.tournament}」報名名單（${reg.players.length} 人）`}</span>
      <button type="button" onClick={onToggle} className="h-9 pointer-fine:h-7 text-ink-2 hover:text-ink underline underline-offset-2 cursor-pointer">{everyone ? '只列報名名單' : '名單外的人？列出全隊'}</button>
    </div>
  )
}

/* ------------------------------------------------------------------ live */
/** Saving while recording: every play goes to the cloud by itself, so there is only a status line — and a button when
 *  that is not running (no cloud: save into this site) or the last automatic save failed (retry). */
/** tone: ok = in the cloud (or saved on this device), pending = a change not synced yet, failed = not saved */
interface SaveState { tone: 'ok' | 'pending' | 'failed'; /** the scoreboard bar's word for a save that did not go through */ unsaved?: string; status: string; button: string | null; saving: boolean; onSave: () => void }

function Live({ state, apply, undo, canUndo, onFinish, onAbandon, save, focus, onToggleFocus, large, onToggleLarge, oppHandOn, oppBatsOn = false, practice = false }: { state: RecordState; apply: (fn: (s: RecordState) => RecordState) => void; undo: () => void; canUndo: boolean; onFinish: () => void; onAbandon: () => void; save: SaveState; focus: boolean; onToggleFocus: () => void; large: boolean; onToggleLarge: () => void; /** the cloud has the 對方投手 columns (or there is no cloud) */ oppHandOn: boolean; /** the cloud has pitching_pa.opp_bats (2026-10-16), or there is no cloud */ oppBatsOn?: boolean; /** 練習紀錄 */ practice?: boolean }) {
  const base = useDataStore((s) => s.base)
  const registrations = useDataStore((s) => s.registrations)
  const reg = useMemo(() => registrationFor(registrations, state.game), [registrations, state.game])
  // mid-game nobody may get stuck: if the 報名名單 is missing someone, the recorder can list the whole team
  const [everyone, setEveryone] = useState(false)
  const sortMode = useRosterSort()
  const pool = useMemo(() => candidateNames(base.roster, everyone ? undefined : reg, sortMode), [base.roster, reg, everyone, sortMode])
  // 隊內賽: the other side as a lineup of its own (its 換人／換投 sheet); nobody plays for both sides
  const intra = state.intra
  const other = useMemo(() => (state.intra ? otherSide(state) : null), [state])
  const ours = useMemo(() => appeared(state), [state])
  const theirs = useMemo(() => (other ? appeared(other) : new Set<string>()), [other])
  const ownPool = useMemo(() => (other ? pool.filter((n) => !theirs.has(n)) : pool), [other, pool, theirs])
  const theirPool = useMemo(() => pool.filter((n) => !ours.has(n)), [pool, ours])
  // (「我隊」「對方」 read as the two sides' names)
  const names = { us: intra?.team ?? TEAM_NAME, opp: state.game.opponent || '對手' }
  const t = (text: string) => (intra ? sideText(text, names) : text)
  // today's bench first, players already substituted out last (greyed out unless re-entry is allowed)
  const pitcherCands = useMemo(() => subCandidates(state, ownPool, 'pitcher'), [state, ownPool])
  const batterCands = useMemo(() => subCandidates(state, ownPool, 'batter'), [state, ownPool])
  const [newPitcher, setNewPitcher] = useState('')
  const [sub, setSub] = useState<{ slot: number; name: string; pos: string }>({ slot: 0, name: '', pos: 'PH' })
  const side = offense(state)
  // who an error at each position is charged to right now (「6 SS 王鼎鈞」)
  const fielders = fieldersNow(state)
  const fielderName = (pos: string) => fielders.get(pos) ? <>{' '}<span className="font-normal opacity-70">{fielders.get(pos)}</span></> : null
  const sc = score(state)
  // the game is over (the last inning decided, a walk-off): say so plainly and hold the pitch pad until 結束比賽 — or
  // 繼續記下一局 (extra innings, a friendly played on)
  const regulation = state.game.innings ?? TEAM.innings
  const over = !state.finished && (state.batting.length > 0 || state.pitching.length > 0) && gameOverNow(state, sc, regulation)
  const overKey = `${state.inning}-${state.half}-${sc.us}-${sc.opp}`
  const [goOn, setGoOn] = useState<string | null>(null)
  const holdOver = over && goOn !== overKey
  // 保留比賽: nothing is recorded until 恢復比賽
  const held = !!state.suspended
  const c = count(state.pitches)
  // (the play being filled in when this page was last closed on this device: it goes on from there)
  const playKey = practice ? PRACTICE_KEY : DRAFT_KEY
  const [kept] = useState(() => readOpenPlay(state, playKey))
  const [plan, setPlan] = useState<PAPlan | null>(kept?.plan ?? null)
  // 先點擊球 (record/infer): after 擊進場內, where the ball went, the special calls and where the batter ended; `auto` is
  // set while the open result is the one worked out from them (the runners then pick it again: 雙殺, 野選, 犧飛…)
  const [ball, setBall] = useState<BallFacts>(kept?.ball ?? {})
  const [auto, setAuto] = useState<string | null>(kept?.auto ?? null)
  const [ballAsk, setBallAsk] = useState<string | null>(null)
  const [rbiTouched, setRbiTouched] = useState(kept?.rbiTouched ?? false)
  const [runnerOpen, setRunnerOpen] = useState(false)
  const [runnerPick, setRunnerPick] = useState<number | null>(null)
  const [tool, setTool] = useState<'none' | 'pitcher' | 'lineup'>('none')
  // 隊內賽: the other side's sheet
  const [theirTool, setTheirTool] = useState<'none' | 'pitcher' | 'lineup'>('none')
  const [theirSub, setTheirSub] = useState<{ slot: number; name: string; pos: string }>({ slot: 0, name: '', pos: 'PH' })
  const [theirNewPitcher, setTheirNewPitcher] = useState('')
  const [errOpen, setErrOpen] = useState(false)
  // 對方代打 (their batter up now is a pinch hitter): a name or number, optional
  const [phOpen, setPhOpen] = useState(false)
  const [phName, setPhName] = useState('')
  // 對方投手 / 對方打序 sheets
  const [oppPitcherOpen, setOppPitcherOpen] = useState(false)
  // opened from the 對方換投 button (straight to a new pitcher) or from the pitcher's chip (更正 first)
  const [oppQuick, setOppQuick] = useState(false)
  const [oppLineupOpen, setOppLineupOpen] = useState(false)
  const oppOptions = useMemo(() => oppPitcherOptions(base, state.game.opponent, state.batting), [base, state.game.opponent, state.batting])
  const oppNameList = useMemo(() => (state.oppNames ? oppBatterNames(base, state.game.opponent) : []), [base, state.game.opponent, state.oppNames])
  const lastOpp = useMemo(() => (state.oppNames ? lastOppLineup(base, state.game.opponent) : null), [base, state.game.opponent, state.oppNames])
  // 對方代跑: names (and earlier pinch runners) seen against this opponent, for the runner sheet's datalist
  const oppPinchNames = useMemo(() => (side === 'opp' ? oppBatterNames(base, state.game.opponent) : []), [base, state.game.opponent, side])
  const oppName = oppBatterOf(state)
  // 對方投手左右投 (we bat) and 對方打者左右打 (they bat) are required: the pitch pad and the results wait for them
  const askOppHand = needsOppHand(state, oppHandOn)
  const askOppBats = needsOppBats(state, oppBatsOn)
  const waitFor = askOppHand ? t('先選對方投手左投或右投') : askOppBats ? t('先選對方打者左打或右打') : null
  // (plate appearances only: the 突破僵局 runners of the half get the pitcher too, but nobody batted)
  const halfRowsWithoutOpp = side === 'us' ? state.batting.filter((b) => b.inning === state.inning && isPA(b) && !b.oppHand && !b.oppPitcher).length : 0
  const [logTab, setLogTab] = useState<'bat' | 'pit'>(side === 'us' ? 'bat' : 'pit')
  // (each half-inning change switches it: 打擊 while we bat, 投球 while we field; the recorder can still pick the other)
  useEffect(() => { setLogTab(side === 'us' ? 'bat' : 'pit') }, [side])
  const halfNow = `${side}:${state.inning}`
  const halfWas = useRef(kept ? halfNow : '')
  useEffect(() => {
    if (halfWas.current === halfNow) return
    halfWas.current = halfNow
    setPlan(null); setRunnerOpen(false); setErrOpen(false); setPhOpen(false); if (hasPlay) toBatter()
  }, [halfNow]) // eslint-disable-line react-hooks/exhaustive-deps
  const hasPlay = state.batting.length > 0 || state.pitching.length > 0
  // 左右開弓: their batter's side was carried over from his last time up, against a pitcher of ours who threw with the
  // other hand — worth a look before the first pitch
  const roster = useDataStore((st) => st.base.roster)
  const batsHint = (() => {
    const now = oppBatsNow(state)
    if (side !== 'opp' || !oppBatsOn || state.pitches.length || (now !== 'L' && now !== 'R')) return null
    const prev = [...state.pitching].reverse().find((p) => p.oppOrder === state.oppOrder && p.oppBats && p.pitcher)
    const hand = (n?: string) => roster.find((r) => r.name === n)?.throws
    const a = hand(prev?.pitcher), b = hand(state.pitcher)
    if (!prev || !a || !b || a === b || (a !== 'L' && a !== 'R') || (b !== 'L' && b !== 'R')) return null
    return `上次${now === 'L' ? '左打' : '右打'}（對${a === 'L' ? '左投' : '右投'}），這次是${b === 'L' ? '左投' : '右投'}：左右開弓的打者可能換邊站，請確認`
  })()
  // every play ends with one line saying what went in, and a way to take it back
  const [toast, setToast] = useState<ToastData | null>(null)
  // 逐打席: a plate appearance already sent, opened in the full editor (LiveEditSheet)
  const [fixPa, setFixPa] = useState<{ side: 'bat' | 'pit'; i: number } | null>(null)
  // 紀錄球速: the pitch whose speed the number pad is asking for
  const [speedAt, setSpeedAt] = useState<number | null>(null)
  const rosterAll = useDataStore((st) => st.base.roster)
  const editNames = useMemo(() => [...new Set([...state.lineup.map((l) => l.name), ...rosterAll.map((r) => r.name)].filter(Boolean))], [state.lineup, rosterAll])
  // the plate appearance just sent: 復原 right after it brings its confirm panel back, filled in (fix one thing, send
  // again) — and one more 復原 takes back the pitch that opened it, which closes it (`from`, see planFrom). Back in its
  // half-inning too: a new one closes what is open, and that took the panel of a third out away again
  const sent = useRef<{ plan: PAPlan; from: 'implied' | 'ip' | 'pick' | null; half: string } | null>(null)
  const undoStep = () => {
    const back = sent.current
    sent.current = null
    undo()
    if (back) { setPlan(back.plan); setRbiTouched(true); planFrom.current = back.from; halfWas.current = back.half }
  }
  const act = (fn: (s: RecordState) => RecordState, sentPlan?: PAPlan) => {
    const next = fn(state)
    apply(() => next)
    sent.current = sentPlan ? { plan: sentPlan, from: planFrom.current, half: halfNow } : null
    const text = describeChange(state, next)
    if (text) setToast({ id: Date.now(), text, action: { label: '復原', onClick: () => { undoStep(); setToast({ id: Date.now() + 1, text: sentPlan ? '已復原：可以修改後再送出' : '已復原上一步' }) } } })
  }
  const openRunners = (row: number | null = null) => { setRunnerPick(row); setRunnerOpen(true); setToast(null) }
  const implied = impliedResult(state.pitches)
  // where the open result came from: ball four / strike three ('implied'), the 擊進場內 chips ('ip'), or a tap ('pick');
  // taking that pitch back (刪最後一球, 復原) closes the result again
  const planFrom = useRef<'implied' | 'ip' | 'pick' | null>(kept?.from ?? null)
  useEffect(() => { if (implied && !plan) { choose(implied); planFrom.current = 'implied' } /* eslint-disable-line react-hooks/exhaustive-deps */ }, [implied])

  const params = useDataStore((st) => st.params)
  // (each pitcher's own pitches: a pitcher who left in the middle of a count keeps the ones he threw — priorPitchers)
  const pitchCount = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of state.pitching) for (const part of pitchesByPitcher(p)) m.set(part.pitcher, (m.get(part.pitcher) ?? 0) + part.pitches.length)
    for (const pr of state.priorPitchers ?? []) m.set(pr.name, (m.get(pr.name) ?? 0) + pr.pitches)
    return m
  }, [state.pitching, state.priorPitchers])
  const currentCount = (pitchCount.get(state.pitcher) ?? 0) + (side === 'opp' ? liveSplit(state).current : 0)
  const countTone = currentCount >= params.pitchMax ? 'critical' : currentCount >= params.pitchWarn ? 'warning' : 'ok'
  // 投手休息表 (Pitch Smart 建議): pitches today = this game + his other games today (a doubleheader). This game's own
  // rows are left out of the saved games (in cloud mode they are synced there already), so nothing counts twice.
  const allOutings = useOutings()
  const otherToday = pitchesToday(state.pitcher, state.game.date, allOutings, state.game.id)
  const restHint = liveRestHint(currentCount + otherToday)
  // a pitcher out there before his rest is over (投手休息表 lists him as 休息中): say so first, in amber at least
  const restNow = useMemo(() => restStatus(state.pitcher, allOutings, state.game.date, TEAM.pitchRest, { excludeGameId: state.game.id }), [state.pitcher, allOutings, state.game.date, state.game.id])
  const restTone = restHint.tone === 'ok' && !restNow.available ? 'warning' : restHint.tone
  // 換投 chips: who is still resting, who pitched lately, who pitched in another game today (reminders, never a lock)
  const restNotes = useMemo(() => {
    const m = new Map<string, { text: string; tone: 'muted' | 'warning' }>()
    const date = state.game.date
    for (const n of pitcherCands.names) {
      const other = pitchesToday(n, date, allOutings, state.game.id)
      if (other) { m.set(n, { text: `今天另一場 ${other} 球`, tone: 'warning' }); continue }
      const st = restStatus(n, allOutings, date, TEAM.pitchRest, { excludeGameId: state.game.id })
      const last = st.days[st.days.length - 1]
      if (!st.available) m.set(n, { text: `休息中・${md(st.earliest)} 起`, tone: 'warning' })
      else if (last && last.date >= addDays(date, -3)) m.set(n, { text: `${md(last.date)} 投 ${last.pitches} 球`, tone: 'muted' })
    }
    return m
  }, [pitcherCands.names, allOutings, state.game.date, state.game.id])
  // 這位打者今天前幾個打席 (plain text under who is up)
  const earlier = useMemo(() => earlierPAs(state), [state])
  const batterSlot = state.lineup[state.slot]
  // (軌跡 is picked on every batted ball: 內滾 → 滾地 and 外飛 → 飛球 are no longer filled in for the recorder, who has seen it)
  // (強度 starts on 中 for a batted ball; tap 中 again, or another, to change it)
  // 改結果 keeps the 落點／軌跡／強度 already picked for the next batted-ball result; 內滾 and 犧觸 can only be grounders
  const lastBall = useRef<Pick<PAPlan, 'loc' | 'traj' | 'quality'> | null>(null)
  const choose = (result: string) => {
    const { traj: _traj, ...plan } = defaultPlan(state, result); void _traj
    // (the ball picked in 先點擊球 comes along when the result is picked by hand)
    const kept = lastBall.current ?? (ball.loc || ball.traj ? { loc: ball.loc, traj: ball.traj, quality: ball.quality } : null)
    lastBall.current = null
    if (NO_BATTED_BALL.has(result)) setPlan(plan)
    else setPlan({ ...plan, quality: '中', ...(GROUND_ONLY.has(result) ? { traj: 'G' } : {}), ...(kept?.loc ? { loc: kept.loc } : {}), ...(kept?.traj && !GROUND_ONLY.has(result) ? { traj: kept.traj } : {}), ...(kept?.quality ? { quality: kept.quality } : {}) })
    setRbiTouched(false); planFrom.current = state.pitches.at(-1) === 'IP' ? 'ip' : 'pick'
    setAuto(null); setBallAsk(null)
  }
  // the result worked out from the ball (record/infer), opened with that ball, the batter where he was put and the
  // result's own runners; or what is still missing, said over the result chips
  const fromBall = (facts: BallFacts) => {
    setBall(facts)
    if (facts.batter === undefined) { setBallAsk(null); return }
    const got = inferResult(state, facts)
    if ('ask' in got) { setBallAsk(got.ask); return }
    const { traj: _traj, ...base } = defaultPlan(state, got.result); void _traj
    const next: PAPlan = { ...base, loc: facts.loc, traj: facts.traj, quality: facts.quality ?? '中', batter: facts.batter }
    setPlan({ ...next, rbi: defaultRbi(next) })
    setRbiTouched(false); planFrom.current = 'ip'; setBallAsk(null)
    setAuto(got.why)
  }
  // (auto) the runners moved: the result as the ball and the runners now read (pure: it runs inside setPlan)
  const reInfer = (p: PAPlan): PAPlan => {
    // (the batter who reached and was then put out keeps his hit: the result says how he got on)
    if (!auto || (p.batter === 'out' && reachedOn(p.result))) return p
    const got = inferResult(state, { ...ball, loc: p.loc, traj: p.traj, batter: p.batter, runners: p.runners })
    return 'result' in got && got.result !== p.result ? { ...p, result: got.result } : p
  }
  // …and say so once it has changed
  const autoResult = useRef<string | null>(null)
  useEffect(() => {
    const was = autoResult.current
    autoResult.current = plan?.result ?? null
    if (!auto || !plan || !was || was === plan.result) return
    const got = inferResult(state, { ...ball, loc: plan.loc, traj: plan.traj, batter: plan.batter, runners: plan.runners })
    if (!('result' in got) || got.result !== plan.result) return
    setAuto(got.why)
    setToast({ id: Date.now(), text: `結果改成「${got.result}」：${got.why}` })
  }, [plan?.result]) // eslint-disable-line react-hooks/exhaustive-deps
  const setDest = (row: number | 'batter', d: Dest) => {
    if (auto && row !== 'batter') { setDests([[row, d]]); return }
    // 外飛／內飛／界外飛 is a caught fly: the batter is out, he cannot be put on a base (2026-11-27 audit: a fly that fell in,
    // a runner thrown out at home, was saved as 外飛 with the batter on base). Not caught: 失誤; fell in: a hit.
    if (plan && row === 'batter' && d !== 'out' && FLY_CAUGHT.has(plan.result) && plan.batter === 'out') {
      setToast({ id: Date.now(), text: `「${plan.result}」是高飛球被接殺、打者出局，不能上壘。沒接到請按「改結果」選「失誤」；球落地是安打，選「一安」等` })
      return
    }
    // 內滾／犧觸 (the batter out) and a runner put out on the play: the batter was safe — a 野選 (both out is 雙殺).
    // The plan becomes 野選 (batted ball kept), with this runner out.
    if (plan && row !== 'batter' && d === 'out' && FC_FROM.has(plan.result) && plan.batter === 'out' && plan.runners[row] !== 'out') {
      const fc = defaultPlan(state, '野選')
      // (the others as the batter's reaching pushes them — the 失誤 layout — rather than 野選's own guess of who was out)
      setPlan({ ...fc, loc: plan.loc, traj: plan.traj, quality: plan.quality, note: plan.note, runners: { ...defaultPlan(state, '失誤').runners, [row]: 'out' } })
      setRbiTouched(false)
      setToast({ id: Date.now(), text: `結果改成「野選」：前面的跑者出局、打者上一壘（打者也出局的話請選「雙殺」）` })
      return
    }
    // 外飛／界外飛 caught and a runner sent home on it (fewer than two out): a 犧飛 — no at bat, the run is his RBI
    if (plan && row !== 'batter' && d === 'home' && SF_FROM.has(plan.result) && plan.batter === 'out' && plan.runners[row] !== 'home' && state.outs < 2) {
      setPlan((p) => (p ? { ...p, result: '犧飛' } : p))
      setDests([[row, d]])
      setToast({ id: Date.now(), text: '結果改成「犧飛」：高飛球被接殺、跑者回本壘得分，不算打數、算打點（漏接沒接到請改成「失誤」）' })
      return
    }
    setDests([[row, d]])
  }
  // several at once (全部進一壘／全部不動)
  const setDests = (moves: Array<[number | 'batter', Dest]>) => setPlan((p) => {
    if (!p) return p
    let moved = p
    for (const [row, d] of moves) moved = row === 'batter' ? { ...moved, batter: d } : { ...moved, runners: { ...moved.runners, [row]: d } }
    // a 趁傳 mark goes away once he no longer goes further than the result gives
    // (a 壘死 mark goes away once he is no longer out)
    // 犧觸／犧飛 with the batter safe: on an error (whose is asked below, as for any 失誤進壘)
    const sacSafe = SAC_RESULTS.has(moved.result) && moved.batter !== 'out'
    const kept = (moved.errAdv ?? []).filter((w) => beyondDefault(state, moved, w))
    const runnerMoved = moves.some(([row]) => row !== 'batter')
    if (runnerMoved) moved = reInfer(moved)
    const next = { ...moved, throws: (moved.throws ?? []).filter((w) => beyondDefault(state, moved, w)), errAdv: sacSafe ? [...kept, 'batter' as const] : kept, runningOuts: (moved.runningOuts ?? []).filter((w) => moved.runners[w] === 'out'), batterRunningOut: moved.batter === 'out' ? moved.batterRunningOut : undefined }
    return rbiTouched ? next : { ...next, rbi: defaultRbi(next) }
  })
  const inPlay = state.pitches[state.pitches.length - 1] === 'IP'
  const openPlay = !!plan || Object.values(ball).some((v) => v !== undefined)
  useEffect(() => {
    writeOpenPlay(openPlay && state.updatedAt ? { id: state.game.id, at: state.updatedAt, plan, rbiTouched, auto, ball, from: planFrom.current } : null, playKey)
  }, [openPlay, plan, rbiTouched, auto, ball, state.game.id, state.updatedAt, playKey])
  useEffect(() => { if (!inPlay) { setBall({}); setBallAsk(null) } }, [inPlay])
  const problems = plan ? planProblems(state, plan) : []
  // the pitch that opened the result is gone: close it (the count no longer ends the plate appearance)
  useEffect(() => {
    if (!plan) return
    if ((planFrom.current === 'implied' && implied !== plan.result) || (planFrom.current === 'ip' && !inPlay)) { setPlan(null); planFrom.current = null }
  }, [implied, inPlay]) // eslint-disable-line react-hooks/exhaustive-deps
  // the runners moved while the result was open (a steal on ball four, a wild pitch on strike three): send them on from
  // where they stand now, never back to where they were
  const runnerKey = state.runners.map((r) => `${r.row}:${r.base}`).join(',')
  useEffect(() => { setPlan((p) => (p ? refreshPlan(state, p, rbiTouched) : p)) }, [runnerKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const thirdWarn = plan ? thirdOutRule(state, plan).warn : undefined
  const ruleWarns = plan ? planWarnings(state, plan) : []
  // 再見: the winning run scores on this play (only the runs up to it count, rule 9.06(f))
  const walkOff = !!plan && !!walkOffRunner(state, plan)
  // after 擊進場內 the plate appearance must end on a ball-in-play result, and every batted ball needs its 落點 and 軌跡
  // 擊進場內 → straight to the results (just below the scoreboard bar)
  const resultsRef = useRef<HTMLDivElement>(null)
  const jump = useRef(false)
  const toResults = () => { jump.current = true }
  // when the opponent batter's side was last picked: the pitch buttons take that place on the screen, and the second tap
  // of a double tap went in as a pitch (2026-12-22); a real tap only (`detail`), never the keyboard. By the events' own
  // times (when the finger came down), not when the page got round to them: a busy iPad draws the pad later than that
  const sideAt = useRef(-Infinity)
  // after 送出 (and at a new half): back up to who is up next — his 左打／右打 and the pitch buttons — not left where 送出 was
  const upRef = useRef<HTMLDivElement>(null)
  const toBatter = () => requestAnimationFrame(() => upRef.current?.scrollIntoView?.({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
  useEffect(() => {
    if (!inPlay || !jump.current) return
    jump.current = false
    resultsRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [inPlay])
  // a batted ball is not sent without its 落點 and 軌跡 (強度 stays optional)
  const missingBall = plan ? missingBattedBall(plan) : []
  const needBall = missingBall.length > 0
  // 失誤進壘 while we field needs whose error it was
  const needErrBy = !!plan && side === 'opp' && !!plan.errAdv?.length && !plan.errBy?.length
  // past where the result alone takes him: on the throw (趁傳進壘) or on a fielding error (失誤進壘, no RBI for that run;
  // while we field it is our error, and the rules make a run that scores this way unearned)
  const throwToggle = (who: number | 'batter', name: string) => {
    if (!plan || !beyondDefault(state, plan, who)) return undefined
    const kind = plan.errAdv?.includes(who) ? 'err' : plan.throws?.includes(who) ? 'throw' : null
    const pick = (k: ExtraBases | null) => {
      const next: PAPlan = { ...plan, throws: (plan.throws ?? []).filter((w) => w !== who), errAdv: (plan.errAdv ?? []).filter((w) => w !== who) }
      if (k === 'throw') next.throws!.push(who)
      if (k === 'err') next.errAdv!.push(who)
      setPlan(rbiTouched ? next : { ...next, rbi: defaultRbi(next) })
    }
    return <AdvChoice name={name} kind={kind} onPick={pick} erring={side === 'opp' ? 'us' : 'them'} />
  }
  const confirm = () => { if (!plan || problems.length || needBall || needErrBy) return; act((s) => { const x = baseOutsFirst(s, plan); return commitPA(x.s, x.plan) }, plan); setPlan(null); setAuto(null); setBall({}); setErrOpen(false); lastBall.current = null; toBatter() }
  // a runner out on a hit: was he hit by the batted ball? (rule 5.09(b)(7): the batter gets a single, the nearest fielder the putout)
  const hitByChoice = (row: number) => {
    if (!plan || plan.runners[row] !== 'out' || !liveBall(plan.result)) return undefined
    const on = !!plan.hitByBall?.includes(row)
    return <button type="button" aria-pressed={on} onClick={() => setPlan((p) => (p ? { ...p, hitByBall: on ? (p.hitByBall ?? []).filter((w) => w !== row) : [...(p.hitByBall ?? []), row] } : p))}
      className={cx('h-9 pointer-fine:h-7 px-2.5 rounded-full border text-[12px] font-medium cursor-pointer', on ? 'border-ink bg-ink text-bg' : 'border-border bg-surface text-ink-2 hover:bg-surface-2')}>被打擊球打到</button>
  }
  // 三振／保送 with a runner set to 出局: how (盜壘失敗 unless picked otherwise)
  const outHowChoice = (row: number) => (plan && NO_BIP_OUT.has(plan.result) && plan.runners[row] === 'out'
    ? <span role="group" aria-label="怎麼出局" className="flex gap-1 flex-wrap">{(['cs', 'pk', 'run'] as const).map((k) => (
      <button key={k} type="button" aria-pressed={(plan.outHow?.[row] ?? 'cs') === k} onClick={() => setPlan((p) => (p ? { ...p, outHow: { ...p.outHow, [row]: k } } : p))}
        className={cx('h-9 pointer-fine:h-7 px-2.5 rounded-full border text-[12px] font-medium cursor-pointer', (plan.outHow?.[row] ?? 'cs') === k ? 'border-ink bg-ink text-bg' : 'border-border bg-surface text-ink-2 hover:bg-surface-2')}>{OUT_HOW_LABEL[k]}</button>
    ))}</span>
    : undefined)
  // the opponent's runs on this play, called by the rules (record/earned.ts) on the inning as it would stand; tap one to call it by hand
  const runCalls = (() => {
    if (!plan || side !== 'opp') return []
    const row = state.pitching.length
    const who = [
      ...state.runners.filter((r) => r.side === 'opp' && plan.runners[r.row] === 'home').map((r) => ({ key: String(r.row), row: r.row, name: r.name })),
      ...(plan.batter === 'home' ? [{ key: 'batter', row, name: oppName || t(`對方第 ${state.oppOrder} 棒`) }] : []),
    ]
    if (!who.length) return []
    const pre = baseOutsFirst(state, { ...plan, earnedBy: undefined })
    const after = commitPA(pre.s, pre.plan)
    const calls = earnedAll(after.pitching)
    return who.map((w) => ({ ...w, earned: plan.earnedBy?.[w.key] ?? after.pitching[w.row]?.code === 'ER', why: calls.get(w.row)?.why, byHand: plan.earnedBy?.[w.key] !== undefined }))
  })()
  const liveCalls = logTab === 'pit' ? earnedAll(state.pitching) : new Map<number, { why?: string }>()
  const willEnd = plan ? state.outs + (plan.batter === 'out' ? 1 : 0) + Object.values(plan.runners).filter((d) => d === 'out').length >= 3 : false
  // one line of what 送出 will write: 「林昱丞 一安・曾亭維 上3B・打點 1」
  const planSummary = (() => {
    if (!plan) return ''
    const where = (d: Dest) => (d === 'home' ? '得分' : d === 'out' ? '出局' : `上${d}B`)
    const who = side === 'us' ? batterSlot?.name ?? '打者' : oppName || t(`對方第 ${state.oppOrder} 棒`)
    const moves = [...state.runners].sort((a, b) => b.base - a.base).flatMap((r) => { const d = plan.runners[r.row] ?? r.base; return d === r.base ? [] : [`${r.name} ${where(d)}`] })
    const batter = plan.batter === 'out' ? (reachedOn(plan.result) ? '打者出局' : '') : plan.batter === 'home' ? '' : plan.batter !== 1 ? `打者${where(plan.batter)}` : ''
    return [`${who} ${plan.result}`, ...moves, batter, plan.rbi ? `打點 ${plan.rbi}` : ''].filter(Boolean).join('・')
  })()
  // substitutions: 換人 works in both halves (defensive changes happen while we field) on any slot, defaulting to the current batter
  // while fielding the 守位 box starts from the slot's position — except a P that is no longer the pitcher (after a fielder
  // moved to the mound), which would put a second P in the lineup
  const fieldPos = (i: number) => { const l = state.lineup[i]; return !l || (l.pos === 'P' && l.name !== state.pitcher) ? '' : l.pos }
  const openTool = (t: 'pitcher' | 'lineup') => {
    if (tool === t) { setTool('none'); return }
    if (t === 'lineup') setSub({ slot: state.slot, name: '', pos: side === 'us' ? 'PH' : fieldPos(state.slot) })
    setTool(t)
    setToast(null)
  }
  // 代跑 from the runner's own menu: that runner's batting slot, as PR
  const slotOfRunner = (r: { row: number; name: string }) => { const o = state.batting[r.row]?.order; return o && state.lineup[o - 1]?.name === r.name ? o - 1 : state.lineup.findIndex((l) => l.name === r.name) }
  const openSub = (slot: number, pos: string) => { setSub({ slot, name: '', pos }); setTool('lineup'); setRunnerOpen(false) }
  const pickSubPos = (pos: string) => setSub((x) => {
    // picking PR on a slot that is not on base jumps to the lead runner's slot
    const runners = state.runners.filter((r) => r.side === 'us').sort((a, b) => b.base - a.base)
    const onBase = runners.some((r) => slotOfRunner(r) === x.slot)
    const lead = runners.map(slotOfRunner).find((i) => i >= 0)
    return { ...x, pos, slot: pos === 'PR' && !onBase && lead !== undefined ? lead : x.slot }
  })
  // while we field, everyone needs a real position: a PH / PR left as is, or two players at one spot, is flagged
  const posIssues = side !== 'opp' ? [] : state.lineup.flatMap((l, i) => {
    if (!l.name) return []
    if (l.pos === 'PH' || l.pos === 'PR' || !l.pos) return [{ slot: i, text: `第 ${i + 1} 棒 ${l.name} 還是${l.pos === 'PR' ? '代跑' : l.pos === 'PH' ? '代打' : '沒有守位'}` }]
    const twin = state.lineup.findIndex((o, k) => k < i && o.name && o.pos === l.pos && l.pos !== 'DH')
    return twin >= 0 ? [{ slot: i, text: `第 ${twin + 1} 棒 ${state.lineup[twin].name} 和第 ${i + 1} 棒 ${l.name} 都守 ${l.pos}` }] : []
  })
  const subSlot = state.lineup[sub.slot]
  // a position-only change is allowed, but a bare PH / PR with nobody picked is not (it would restamp the batter's position)
  const canSub = !!subSlot && (!!sub.name || (!!sub.pos && sub.pos !== subSlot.pos && sub.pos !== 'PH' && sub.pos !== 'PR'))
  const confirmSub = () => { if (!canSub) return; act((s) => substitute(s, sub.slot, sub.name, sub.pos)); setSub({ slot: state.slot, name: '', pos: 'PH' }); setTool('none') }
  // 隊內賽: the other side's 換人／代打／代跑／換投, the same sheet (model intraSub / intraPitcher)
  const theyBat = side === 'opp'
  const theirFieldPos = (i: number) => { const l = other?.lineup[i]; return !l || (l.pos === 'P' && l.name !== other?.pitcher) ? '' : l.pos }
  const openTheirs = (t2: 'pitcher' | 'lineup') => {
    if (theirTool === t2) { setTheirTool('none'); return }
    if (t2 === 'lineup') setTheirSub({ slot: state.oppOrder - 1, name: '', pos: theyBat ? 'PH' : theirFieldPos(state.oppOrder - 1) })
    setTheirTool(t2); setTool('none'); setToast(null)
  }
  const theirSlotOfRunner = (r: { row: number }) => (state.pitching[r.row]?.oppOrder ?? 0) - 1
  const pickTheirPos = (pos: string) => setTheirSub((x) => {
    const lead = state.runners.filter((r) => r.side === 'opp').sort((a, b) => b.base - a.base).map(theirSlotOfRunner).find((i) => i >= 0)
    const onBase = state.runners.some((r) => r.side === 'opp' && theirSlotOfRunner(r) === x.slot)
    return { ...x, pos, slot: pos === 'PR' && !onBase && lead !== undefined ? lead : x.slot }
  })
  const theirSlot = other?.lineup[theirSub.slot]
  const canTheirSub = !!theirSlot && (!!theirSub.name || (!!theirSub.pos && theirSub.pos !== theirSlot.pos && theirSub.pos !== 'PH' && theirSub.pos !== 'PR'))
  const theirBatters = useMemo(() => (other ? subCandidates(other, theirPool, 'batter') : null), [other, theirPool])
  const theirPitchers = useMemo(() => (other ? subCandidates(other, theirPool, 'pitcher') : null), [other, theirPool])
  // their pitchers' 用球 so far (our plate appearances against each, the one in progress too)
  const theirCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of state.batting) if (p.oppPitcher) m.set(p.oppPitcher, (m.get(p.oppPitcher) ?? 0) + p.pitches.length)
    const now = state.oppPitcher?.name
    if (now && side === 'us') m.set(now, (m.get(now) ?? 0) + state.pitches.length)
    return m
  }, [state.batting, state.oppPitcher, state.pitches, side])
  // without a DH the old pitcher bats as P: say what 換投 does to the lineup
  const pSlot = state.lineup.findIndex((l) => l.name === state.pitcher && l.pos === 'P')
  const pitcherHint = !newPitcher || pSlot < 0 ? null
    : state.lineup.some((l) => l.name === newPitcher) ? `${newPitcher} 改守投手；${state.pitcher} 還在第 ${pSlot + 1} 棒，接著用「換人」換掉他或改他的守位` : `${newPitcher} 接替 ${state.pitcher} 的第 ${pSlot + 1} 棒`
  const toolExtras = (
    <div className="basis-full flex items-center gap-x-4 gap-y-1 flex-wrap">
      {!intra && <label className="inline-flex items-center gap-2 text-[12px] text-ink-2">被換下的球員<Select aria-label="被換下的球員" size="sm" value={reentryMode(state)} onChange={(e) => { const m = e.target.value as ReentryMode; apply((s) => setReentryMode(s, m)) }} options={REENTRY_OPTIONS.map((o) => ({ ...o, label: o.label.replace(/（.*$/, '') }))} /></label>}
      <Checkbox label="記對方打者姓名" className="min-h-9 pointer-fine:min-h-7" checked={!!state.oppNames} onChange={(on) => apply((s) => setOppNames(s, on))} />
      <Checkbox label="紀錄我隊投手球速" className="min-h-9 pointer-fine:min-h-7" checked={!!state.speedOn?.us} onChange={(on) => apply((s) => setSpeedOn(s, 'us', on))} />
      <Checkbox label="紀錄對方投手球速" className="min-h-9 pointer-fine:min-h-7" checked={!!state.speedOn?.opp} onChange={(on) => apply((s) => setSpeedOn(s, 'opp', on))} />
      {!intra && <label className="inline-flex items-center gap-2 text-[12px] text-ink-2">對方打序<Select aria-label="對方打序幾棒" size="sm" value={String(oppCycle(state))} onChange={(e) => apply((s) => setOppSlots(s, Number(e.target.value)))} options={ORDER_SIZES} /></label>}
      {!!reg?.players.length && <RegistrationHint reg={reg} everyone={everyone} onToggle={() => setEveryone(!everyone)} />}
    </div>
  )

  const offRunners = state.runners.filter((r) => r.side === side)
  const who = side === 'us'
    ? <>第 {state.slot + 1} 棒 <span style={{ color: BOARD.ink }} className="font-medium">{batterSlot?.name ?? '—'}</span> {batterSlot?.pos}</>
    : <>{t('對方')}第 {state.oppOrder} 棒{oppName ? ` ${oppName}` : ''}・投手 <span style={{ color: BOARD.ink }} className="font-medium">{state.pitcher}</span> <span className={cx('tnum', countTone === 'critical' ? 'text-critical' : countTone === 'warning' ? 'text-warning' : '')}>{currentCount} 球</span></>
  // 暴投／捕逸 from the pitch row: one tap, everyone moves up (復原 if only some did, then use the runner sheet)
  const allUp = (kind: 'wp' | 'pb' | 'bk') => { act((s) => (kind === 'bk' ? balk(s) : wildPitch(s, kind))); setRunnerOpen(false) }
  // 延長賽突破僵局: the runners go on first (the pitch pad waits; 換投／換人 still work)
  const due = tiebreakDue(state)
  const quickBase = 'h-10 pointer-fine:h-9 px-3 rounded-[var(--radius-sm)] border text-[13px] font-medium cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-default'
  const quick = cx(quickBase, 'border-border bg-surface text-ink hover:bg-surface-2 active:bg-surface-3')
  // pressed (an open picker): the ink colours in place of the surface ones, not after them (bg-surface would still win)
  const quickOn = (on: boolean) => (on ? cx(quickBase, 'border-ink bg-ink text-bg') : quick)
  const secondary = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-[12px] text-muted min-h-9">
        <span role="status" className={cx('min-w-0 inline-flex items-center gap-1.5', save.tone === 'failed' && 'text-critical-text font-medium', save.tone === 'pending' && 'text-warning-text')}>
          <span aria-hidden className={cx('size-2 rounded-full shrink-0', save.tone === 'failed' ? 'bg-critical' : save.tone === 'pending' ? 'bg-warning' : 'bg-good')} />{save.status}
        </span>
        {state.firstPitchAt && <span className="tnum shrink-0" title="比賽時間會依第一球和最後一個打席的時間自動帶入">{hhmm(state.firstPitchAt)} 開賽</span>}
        {save.button && <Button variant={save.tone === 'failed' ? 'outline' : 'ghost'} size="sm" icon={<Save />} onClick={save.onSave} disabled={save.saving}>{save.saving ? '儲存中…' : save.button}</Button>}
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        <Button variant="ghost" size="sm" icon={focus ? <Minimize2 /> : <Maximize2 />} onClick={onToggleFocus} aria-pressed={focus}>{focus ? <><span className="max-[400px]:hidden">離開全螢幕</span><span className="min-[401px]:hidden">離開</span></> : '全螢幕'}</Button>
        <Button variant="ghost" size="sm" icon={<Type />} onClick={onToggleLarge} aria-pressed={large} title="按鈕和字放大一級，大太陽下比較好看（這台裝置會記住）">{large ? '一般字' : '大字'}</Button>
        {/* 主客 set wrong: switch before the first plate appearance is sent (who bats first follows) */}
        {canSwitchHomeAway(state) && <Button variant="ghost" size="sm" onClick={() => {
          const to = state.game.homeAway === '主' ? '客場（我隊先攻）' : '主場（對方先攻）'
          if (window.confirm(`改成${to}？${state.pitches.length ? `\n目前記的 ${state.pitches.length} 球會清掉。` : ''}`)) act(switchHomeAway)
        }}>切換主客場</Button>}
        {!practice && <Button variant="ghost" size="sm" icon={<RefreshCw />} onClick={onAbandon}>放棄這場</Button>}
        {!practice && !state.suspended && <Button variant="ghost" size="sm" onClick={() => { if (window.confirm('保留這場比賽（因雨、天黑暫停，改天續賽）？\n進度會留在雲端和這台裝置；保留期間比賽頁寫「保留中」，不算進戰績。續賽時按「恢復比賽」接著記。')) act((s) => ({ ...s, suspended: new Date().toISOString() })) }}>保留比賽</Button>}
        {/* the two that end something sit together at the end, apart from how the screen looks (2026-11-27 audit: 結束半局
            sat between 大字 and 切換主客場) */}
        <span className="ml-auto flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => { if (window.confirm('確定手動結束這個半局？壘上跑者會記為殘壘。')) act(endHalf) }}>結束半局</Button>
          <Button variant="outline" size="sm" icon={<Flag />} onClick={onFinish}>{practice ? '結束練習' : '結束比賽'}</Button>
        </span>
      </div>
    </div>
  )

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      {/* the scoreboard keeps its size under 大字 (it is big already; the team name needs the width) */}
      {practice && (
        <div role="note" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2 text-[12px] text-ink flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 flex-1 basis-60">練習模式：這場只存在這台裝置，不會同步到雲端、不會出現在即時比分、也不算進任何數據。</span>
          <Link to="/guide/cheatsheet" className="inline-flex items-center min-h-9 pointer-fine:min-h-7 text-ink-2 hover:text-ink underline underline-offset-2">看小抄</Link>
          <Link to="/record" className="inline-flex items-center min-h-9 pointer-fine:min-h-7 text-ink-2 hover:text-ink underline underline-offset-2">回到正式紀錄</Link>
        </div>
      )}
      <LiveBar state={state} us={sc.us} opp={sc.opp} balls={c.balls} strikes={c.strikes} side={side} who={who} onRunners={() => openRunners()} onUndo={undoStep} canUndo={canUndo} focus={focus} practice={practice} unsaved={save.unsaved} />
      <div className="record-zoom grid grid-cols-1 xl:grid-cols-12 [@media_(orientation:landscape)_and_(max-height:520px)]:grid-cols-12 gap-4 md:gap-5 items-start">
        <div className="xl:col-span-8 [@media_(orientation:landscape)_and_(max-height:520px)]:col-span-8 flex flex-col gap-4 min-w-0">
          <div ref={upRef} aria-hidden className="scroll-mt-[196px] sm:scroll-mt-[150px]" />
          <Card still bodyClassName="p-4 md:p-5 flex flex-col gap-4">
            {held && (
              <div role="status" className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-border-strong bg-surface-2 p-3">
                <div className="text-[15px] font-semibold text-ink">這場比賽保留中：{names.us} {sc.us} : {sc.opp} {names.opp}・第 {state.inning} 局{state.half === 'top' ? '上' : '下'}</div>
                <p className="text-[12px] text-ink-2">比賽頁寫「保留中」，不算進戰績。續賽時（在任何一台裝置的「紀錄比賽」按「接續」）按下面的按鈕，從現在的局數、出局和壘上狀況接著記。</p>
                <Button variant="primary" className="self-start" onClick={() => apply((s) => { const { suspended: _s, ...rest } = s; void _s; return rest })}>恢復比賽</Button>
              </div>
            )}
            {holdOver && !held && (
              <div role="status" className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-accent-soft p-3">
                <div className="text-[15px] font-semibold text-ink">比賽結束：{names.us} {sc.us} : {sc.opp} {names.opp}</div>
                <p className="text-[12px] text-ink-2">{state.half === 'bottom' && state.inning >= regulation && (state.game.homeAway === '主' ? sc.us > sc.opp : sc.opp > sc.us) ? '主隊在最後一局下半超前（再見）' : `第 ${regulation} 局打完已分出勝負`}。按下面填勝敗投並儲存；要延長或繼續打再按「繼續記下一局」。</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" icon={<Flag />} onClick={onFinish}>{practice ? '結束練習' : '結束比賽：填勝敗投並儲存'}</Button>
                  <Button variant="outline" onClick={() => setGoOn(overKey)}>繼續記下一局</Button>
                </div>
              </div>
            )}
            {/* 對方投手: asked while we bat until 左投／右投／不知道 is picked (first, and after every 對方換投) */}
            {askOppHand && <OppPitcherStrip name={state.oppPitcher?.name} onHand={(hand) => act((s) => answerOppHand(s, hand))} onName={() => { setOppPitcherOpen(true); setToast(null) }} />}
            {/* who is up */}
            <div className="flex items-center justify-between gap-x-3 gap-y-2 flex-wrap">
              {side === 'us' ? (
                <div className="flex items-center gap-3 min-w-0">
                  <PlateBadge size={44}>{state.slot + 1}</PlateBadge>
                  <div className="min-w-0"><div className="text-[12px] text-muted">{t('我隊')}打者・第 {state.slot + 1} 棒</div><div className="font-display text-[22px] font-bold text-ink leading-7 truncate">{batterSlot?.name ?? '—'} <span className="font-sans text-muted font-normal text-[13px]">{batterSlot?.pos}</span></div></div>
                </div>
              ) : (
                <div className="flex items-center gap-3 min-w-0">
                  <PlateBadge size={44} active={false}>{state.oppOrder}</PlateBadge>
                  <div className="min-w-0"><div className="text-[12px] text-muted truncate">{t('我隊')}投手 {state.pitcher}・用球 <span className={cx('tnum font-semibold', countTone === 'critical' ? 'text-critical-text' : countTone === 'warning' ? 'text-warning-text' : 'text-ink')} title={`提醒 ${params.pitchWarn} 球、上限 ${params.pitchMax} 球（可在資料匯入頁調整）`}>{currentCount}{countTone === 'critical' ? `・已達 ${params.pitchMax} 球` : countTone === 'warning' ? '・注意' : ''}</span></div>
                    <div className={cx('text-[12px] leading-snug', restTone === 'critical' ? 'text-critical-text' : restTone === 'warning' ? 'text-warning-text' : 'text-muted')} title={`${TEAM.pitchRest.source}，只是提醒`}>{restNow.available ? restHint.short : `休息未滿，${mdWeek(restNow.earliest)}起才建議出賽・這場後${restHint.rest ? `需休 ${restHint.rest} 天` : '不用多休'}`}{restHint.warn ? `・${restHint.warn}` : ''}{otherToday ? `（今天共 ${currentCount + otherToday} 球）` : ''}</div><div className="flex items-center gap-x-2 gap-y-1 flex-wrap"><div className="font-display text-[22px] font-bold text-ink leading-7 truncate min-w-0">{t('對方')}第 {state.oppOrder} 棒{oppName && <span className="ml-1.5">{oppName}</span>}</div>
                      {oppBatsOn && !askOppBats && <OppBatsChips value={oppBatsNow(state)} onPick={(b) => apply((s) => setOppBats(s, b))} />}</div>
                    {batsHint && <p role="status" className="text-[12px] text-warning-text basis-full">{batsHint}</p>}
                    {state.oppNames && !intra && <button type="button" onClick={() => { setOppLineupOpen(true); setToast(null) }} className="h-9 pointer-fine:h-7 text-[12px] text-ink-2 hover:text-ink underline underline-offset-2 cursor-pointer">{state.oppLineup?.[state.oppOrder - 1] ? '改姓名／代打' : '＋填姓名'}</button>}</div>
                </div>
              )}
              <div className="flex items-center gap-1.5 shrink-0">
                {side === 'opp' && <Button variant="outline" size="sm" onClick={() => openTool('pitcher')} icon={<ArrowRightLeft />}>{intra ? names.us : ''}換投</Button>}
                <Button variant="outline" size="sm" onClick={() => openTool('lineup')} icon={<ArrowRightLeft />}>{intra ? names.us : ''}{side === 'us' ? '代打' : '換人'}</Button>
                {intra && <Button variant="outline" size="sm" onClick={() => openTheirs(theyBat ? 'lineup' : 'pitcher')} icon={<ArrowRightLeft />} title={`${names.opp}換人、代打、代跑或換投`}>{names.opp}{theyBat ? '代打／換人' : '換投／換人'}</Button>}
                {side === 'us' && !intra && oppHandOn && !askOppHand && <Button variant="outline" size="sm" onClick={() => { setOppQuick(true); setOppPitcherOpen(true); setToast(null) }} icon={<ArrowRightLeft />} title="對方換了一位投手：選左投／右投（可先填姓名）就完成">對方換投</Button>}
                {side === 'us' && !intra && oppHandOn && !askOppHand && <Button variant="outline" size="sm" onClick={() => { setOppQuick(false); setOppPitcherOpen(true); setToast(null) }} title="記錯了要更正，或對方換投時點這裡">{oppPitcherLabel(state.oppPitcher)}</Button>}
                {side === 'us' && <span className="text-[12px] text-muted tnum whitespace-nowrap" title="對方現在這位投手投給我們的球數（從他上場或上次換投算起）">{intra ? `${names.opp}投手 ${state.oppPitcher?.name ?? ''}` : '對方投手'} <span className="text-ink font-medium">{oppPitchCount(state)}</span> 球</span>}
                {side === 'opp' && !intra && <Button variant="outline" size="sm" aria-expanded={phOpen} onClick={() => { setPhOpen(!phOpen); setPhName(''); setToast(null) }} title="對方換人代打時點這裡">對方代打</Button>}
              </div>
            </div>

            {side === 'opp' && !intra && phOpen && (
              <form className="flex items-center gap-2 flex-wrap -mt-1" onSubmit={(e) => { e.preventDefault(); act((s) => pinchHitOpp(s, phName)); setPhOpen(false) }}>
                <span className="text-[12px] text-ink-2">對方第 {state.oppOrder} 棒代打</span>
                <Input aria-label="對方代打的姓名或背號" value={phName} onChange={(e) => setPhName(e.target.value)} maxLength={40} list="opp-ph-names" placeholder="姓名或背號（選填）" className="w-[180px] max-w-full" />
                <datalist id="opp-ph-names">{oppPinchNames.map((n) => <option key={n} value={n} />)}</datalist>
                <Button type="submit" size="sm" variant="primary">記為代打</Button>
                <span className="basis-full text-[11px] text-muted">只記這個打席是代打（不填姓名就記「對方代打」）</span>
              </form>
            )}

            {earlier.length > 0 && (
              <p className="text-[12px] text-muted leading-relaxed -mt-2">
                {side === 'us' ? '今天' : t(`對方第 ${state.oppOrder} 棒今天`)}{earlier.map((e) => `　第${e.n}打席 ${e.text}${e.vs ? `（投手 ${e.vs}）` : ''}`).join('')}
              </p>
            )}

            {posIssues.length > 0 && (
              <div role="status" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2 flex flex-col gap-1">
                {posIssues.map((x) => (
                  <div key={x.slot} className="flex items-center gap-2 text-[12px] text-ink">
                    <span className="flex-1 min-w-0">{x.text}，守備位置要改一下</span>
                    <button type="button" onClick={() => openSub(x.slot, '')} className="shrink-0 h-9 pointer-fine:h-7 text-ink-2 hover:text-ink underline underline-offset-2 cursor-pointer">設定守位</button>
                  </div>
                ))}
              </div>
            )}

            {due && <TiebreakCard state={state} onPlace={() => act(placeTiebreak)} onSkip={() => act(skipTiebreak)} onRule={(rule) => apply((s) => setTiebreakRule(s, rule))} />}

            {/* pitches, with the runner plays between them */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 min-h-8">
                <span className="text-[12px] text-muted shrink-0">逐球</span>
                <PitchPlays pitches={state.pitches} events={state.plays} />
                {state.pitches.length > 0 && <Button variant="outline" size="sm" className="ml-auto shrink-0" icon={<Delete />} onClick={() => apply(undoPitch)} aria-label="刪最後一球">刪一球</Button>}
              </div>
              {waitFor && !due && askOppBats && !askOppHand ? (
                // (2026-11-27 audit: the pad simply went grey with one line under it, which read as frozen in the sun)
                <div role="group" aria-label="對方打者左打或右打" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-accent-soft p-3 flex flex-col gap-2">
                  <p role="status" className="text-[16px] font-semibold text-ink">{t(`對方第 ${state.oppOrder} 棒`)}{oppName ? ` ${oppName}` : ''}：左打還是右打？</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(['L', 'R'] as const).map((b) => <button key={b} type="button" onClick={(e) => { sideAt.current = e.timeStamp; apply((s) => setOppBats(s, b)) }} className="press h-14 rounded-[var(--radius-sm)] bg-ink text-bg text-[17px] font-semibold cursor-pointer hover:bg-[color-mix(in_srgb,var(--ink)_86%,var(--bg))]">{OPP_BATS_LABEL[b]}</button>)}
                  </div>
                  <span className="text-[12px] text-ink-2">先選對方打者左打或右打才能記投球；左右開弓就選他這次站的那邊</span>
                </div>
              ) : waitFor && !due ? <p role="status" className="text-[13px] font-medium text-ink">{waitFor}{askOppHand ? '（看不出來就按「不知道」）' : '（左右開弓就選他這次站的那邊）'}</p> : null}
              <div onClickCapture={(e) => { if (e.detail > 0 && e.timeStamp - sideAt.current < 450) e.stopPropagation() }}>
              <PitchPad onPitch={(code) => { if (inPlay || waitFor || holdOver || held) return; apply((s) => addPitch(s, code)); if (speedAsked(state)) setSpeedAt(state.pitches.length); if (code === 'IP') toResults() }} disabled={!!plan || inPlay || due || !!waitFor || holdOver || held} twoStrikes={c.strikes === 2} />
              </div>
            </div>

            {/* between pitches: runners, wild pitches, our errors */}
            {(
              <div className="flex flex-wrap items-center gap-1.5">
                {offRunners.length > 0 && (
                  <button type="button" onClick={() => openRunners()} className={cx(quick, 'border-ink/30')}>
                    壘上跑者<span className="ml-1.5 text-muted tnum">{[...offRunners].sort((a, b) => a.base - b.base).map((r) => `${r.base}B`).join(' ')}</span>
                  </button>
                )}
                {offRunners.length > 0 && <button type="button" onClick={() => allUp('wp')} className={quick} title="壘上跑者各進一壘">暴投{side === 'opp' && state.extras.wp > 0 && <span className="tnum ml-1">×{state.extras.wp}</span>}</button>}
                {offRunners.length > 0 && <button type="button" onClick={() => allUp('pb')} className={quick} title="壘上跑者各進一壘">捕逸{side === 'opp' && state.extras.pb > 0 && <span className="tnum ml-1">×{state.extras.pb}</span>}</button>}
                {side === 'opp' && offRunners.length === 0 && (['wp', 'pb'] as const).map((k) => <button key={k} type="button" onClick={() => apply((s) => addExtra(s, k))} className={quick}>{k === 'wp' ? '暴投' : '捕逸'}{state.extras[k] > 0 && <span className="tnum ml-1">×{state.extras[k]}</span>}</button>)}
                {side === 'opp' && (
                  <button type="button" aria-expanded={errOpen} onClick={() => setErrOpen(!errOpen)} className={quickOn(errOpen)}>{t('我隊失誤')}{state.extras.errors?.length ? <span className="tnum ml-1">×{state.extras.errors.length}</span> : null}</button>
                )}
                {side === 'us' && (
                  <button type="button" aria-expanded={errOpen} onClick={() => setErrOpen(!errOpen)} className={quickOn(errOpen)}>{t('對方失誤')}{state.extras.oppErrors?.length ? <span className="tnum ml-1">×{state.extras.oppErrors.length}</span> : null}</button>
                )}
                {state.extras.pka > 0 && <span className="inline-flex items-center text-[12px] text-ink-2 h-9 px-2 rounded-[6px] bg-surface-2">牽制 <span className="tnum text-ink font-medium ml-1">×{state.extras.pka}</span></span>}
                {side === 'us' && errOpen && (
                  <div className="basis-full flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-muted basis-full">{t('對方誰失誤')}（例如捕手漏接界外飛球點 C；打擊結果是「失誤」的那次不用再點；跑者因失誤多跑壘，在「壘上跑者」記失誤進壘）</span>
                    {[...FIELD_POSITIONS, UNKNOWN_FIELDER].map((pos) => {
                      const n = (state.extras.oppErrors ?? []).filter((x) => x === pos).length
                      const label = pos === UNKNOWN_FIELDER ? '不知道' : posNum(pos)
                      return (
                        <span key={pos} className="inline-flex items-center rounded-[var(--radius-sm)] border border-border overflow-hidden text-[13px]">
                          <button type="button" onClick={() => act((s) => addOppError(s, pos))} className="h-10 pointer-fine:h-9 px-3 hover:bg-surface-2 cursor-pointer">{label}{n > 0 && <span className="tnum font-medium ml-1">×{n}</span>}</button>
                          {n > 0 && <button type="button" aria-label={`對方 ${label} 失誤減一`} onClick={() => apply((s) => removeOppError(s, pos))} className="h-10 pointer-fine:h-9 px-2 border-l border-border text-muted hover:text-ink cursor-pointer">−</button>}
                        </span>
                      )
                    })}
                  </div>
                )}
                {side === 'opp' && errOpen && (
                  <div className="basis-full flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-muted basis-full">誰失誤（例如一安＋左外野漏接點 LF；打擊結果是「失誤」的那次不用再點，用「這次失誤算給」選人）</span>
                    {FIELD_POSITIONS.map((pos) => {
                      const n = (state.extras.errors ?? []).filter((x) => x === pos).length
                      return (
                        <span key={pos} className="inline-flex items-center rounded-[var(--radius-sm)] border border-border overflow-hidden text-[13px]">
                          <button type="button" onClick={() => act((s) => addError(s, pos))} className="h-10 pointer-fine:h-9 px-3 hover:bg-surface-2 cursor-pointer">{posNum(pos)}{fielderName(pos)}{n > 0 && <span className="tnum font-medium ml-1">×{n}</span>}</button>
                          {n > 0 && <button type="button" aria-label={`${pos} 失誤減一`} onClick={() => apply((s) => removeError(s, pos))} className="h-10 pointer-fine:h-9 px-2 border-l border-border text-muted hover:text-ink cursor-pointer">−</button>}
                        </span>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* the result */}
            {!plan ? (
              <div ref={resultsRef} className="flex flex-col gap-2.5 scroll-mt-[196px] sm:scroll-mt-[150px]">
                {inPlay && (
                  <div role="status" className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-accent-soft pl-3 pr-1.5 py-1.5 text-[13px] text-ink">
                    <span className="flex-1 min-w-0">擊進場內：點落點、軌跡和打者到哪，網站判斷結果</span>
                    <button type="button" onClick={() => apply(undoPitch)} className="shrink-0 h-9 px-3 rounded-[var(--radius-sm)] text-[12px] text-ink-2 hover:text-ink hover:bg-surface/60 underline underline-offset-2 cursor-pointer">點錯了，刪掉 IP</button>
                  </div>
                )}
                {inPlay && !due && (
                  <BallFirst facts={ball} onChange={fromBall} disabled={!!waitFor || holdOver || held} />
                )}
                {inPlay && ballAsk && <p role="alert" className="text-[13px] font-medium text-critical-text">判斷不出結果：{ballAsk}。也可以直接從下面選打擊結果</p>}
                {inPlay && <div className="text-[12px] text-ink-2 -mb-1">或直接選打擊結果</div>}
                {!due && <ResultChips onPick={(r) => { if (!waitFor && !holdOver && !held) choose(r) }} only={inPlay ? BIP_RESULTS : undefined} off={state.outs >= 2 || !state.runners.length ? NOT_NOW : undefined} disabled={!!waitFor || holdOver || held} />}
              </div>
            ) : (
              <div className="rounded-[var(--radius-sm)] border border-ink/20 bg-surface-2/50 p-3 md:p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[15px] font-semibold text-ink">{plan.result}{auto ? <span className="ml-2 inline-flex items-center h-5 px-1.5 rounded-full bg-accent-soft text-[11px] font-medium text-ink align-middle">自動判斷：{auto}</span> : null}<span className="text-muted font-normal text-[12px] ml-2">{plan.result === '界外飛' ? '接殺的界外球記為 IP，落點填接球的守備員' : '確認細節後送出'}</span></div>
                  <button type="button" onClick={() => { lastBall.current = plan.loc || plan.traj ? { loc: plan.loc, traj: plan.traj, quality: plan.quality } : null; setBall((b) => ({ ...b, loc: plan.loc, traj: plan.traj, quality: plan.quality, batter: undefined })); setAuto(null); setPlan(null) }} className="h-9 text-[12px] text-ink-2 hover:text-ink cursor-pointer inline-flex items-center gap-1"><X className="size-3.5" />改結果</button>
                </div>
                {!NO_BATTED_BALL.has(plan.result) && <BattedBallPicker result={plan.result} value={plan} onChange={(v) => setPlan({ ...plan, ...v })} required />}
                {plan.result === '失誤' && <ErrorFielderPicker loc={plan.loc} onPick={(loc) => setPlan({ ...plan, loc })} name={side === 'opp' ? fielderName : undefined} ours={side === 'opp'} />}
                <div>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-[12px] text-ink-2">跑者去向</span>
                    {state.runners.length > 0 && (
                      <span className="flex gap-1.5 ml-auto">
                        <button type="button" onClick={() => setDests(state.runners.map((r) => [r.row, r.base >= 3 ? 'home' : ((r.base + 1) as Base)]))} className="h-9 pointer-fine:h-7 px-3 rounded-full border border-border bg-surface text-[12px] font-medium text-ink-2 hover:bg-surface-2 cursor-pointer">全部進一壘</button>
                        <button type="button" onClick={() => setDests(state.runners.map((r) => [r.row, r.base]))} className="h-9 pointer-fine:h-7 px-3 rounded-full border border-border bg-surface text-[12px] font-medium text-ink-2 hover:bg-surface-2 cursor-pointer">全部不動</button>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {[...state.runners].sort((a, b) => b.base - a.base).map((r) => (
                      <DestRow key={r.row} label={`${r.base}B ${r.name}`} value={plan.runners[r.row] ?? r.base} onChange={(d) => setDest(r.row, d)} min={r.base} extra={throwToggle(r.row, r.name) ?? outHowChoice(r.row) ?? hitByChoice(r.row)}
                        mistake={side === 'us' && !NO_BIP_OUT.has(plan.result) ? { on: !!plan.runningOuts?.includes(r.row), set: (on) => { setDest(r.row, 'out'); setPlan((p) => (p ? { ...p, runningOuts: [...(p.runningOuts ?? []).filter((w) => w !== r.row), ...(on ? [r.row] : [])] } : p)) } } : undefined}
                        outAt={{ show: plan.runners[r.row] === 'out' && (!!plan.runningOuts?.includes(r.row) || outAtAsked(plan.result)), value: plan.outAt?.[r.row] ?? defaultOutAt(state, plan, r.row), set: (a) => setPlan((p) => (p ? { ...p, outAt: { ...p.outAt, [r.row]: a } } : p)), name: r.name }} />
                    ))}
                    <DestRow label={`打者 ${side === 'us' ? batterSlot?.name ?? '' : oppName || t(`對方第 ${state.oppOrder} 棒`)}`} value={plan.batter} onChange={(d) => setDest('batter', d)} min={1} batter extra={throwToggle('batter', '打者')}
                      // (we bat) he reached and was put out on the same play: 壘上出局 by itself, 壘死 when it was his own mistake
                      mistake={side === 'us' && reachedOn(plan.result) ? { on: !!plan.batterRunningOut, set: (on) => { setDest('batter', 'out'); setPlan((p) => (p ? { ...p, batterRunningOut: on } : p)) } } : undefined}
                      outAt={{ show: reachedOn(plan.result) && plan.batter === 'out', value: plan.outAt?.batter ?? defaultOutAt(state, plan, 'batter'), set: (a) => setPlan((p) => (p ? { ...p, outAt: { ...p.outAt, batter: a } } : p)), name: '打者' }} />
                  </div>
                </div>
                {(!!plan.throws?.length || !!plan.errAdv?.length || [...state.runners.map((r) => r.row as number | 'batter'), 'batter' as const].some((w) => beyondDefault(state, plan, w))) && <p className="text-[11px] text-muted -mt-1">{ADV_HINT}</p>}
                {side === 'us' && !!plan.errAdv?.length && (
                  // 失誤進壘 while we bat: their error; who, if the recorder saw it (else it counts as 不知道)
                  <div className="flex flex-col gap-1.5">
                    <div className="text-[12px] text-ink-2">{t('對方誰失誤')}<span className="text-muted ml-1.5">算對方失誤；沒看清楚可以不點{plan.result === '失誤' ? `（和打擊結果是同一次失誤就不用點${resultErrorPos(plan) ? `，點 ${resultErrorPos(plan)} 也不會多算` : ''}）` : ''}</span></div>
                    <ErrorByChips value={plan.errBy ?? []} onChange={(v) => setPlan({ ...plan, errBy: v })} unknown label={t('對方誰失誤')} />
                  </div>
                )}
                {side === 'opp' && !!plan.errAdv?.length && (
                  // 失誤進壘 while we field: whose error it was (counted as our error on this plate appearance)
                  <div className="flex flex-col gap-1.5">
                    <div className="text-[12px] text-ink-2">誰失誤<span className="text-muted ml-1.5">{t('算我隊守備失誤')}；兩人都有就都點{resultErrorPos(plan) ? `；和打擊結果同一次失誤就點 ${resultErrorPos(plan)}（不會多算）` : ''}</span></div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="誰失誤">
                      {FIELD_POSITIONS.map((pos) => {
                        const on = !!plan.errBy?.includes(pos)
                        return <button key={pos} type="button" aria-pressed={on} onClick={() => setPlan({ ...plan, errBy: on ? plan.errBy!.filter((x) => x !== pos) : [...(plan.errBy ?? []), pos] })} className={cx(chipBtn(on), 'min-w-11 h-9 px-2.5 text-[12px]')}>{posNum(pos)}{fielderName(pos)}</button>
                      })}
                    </div>
                  </div>
                )}
                {problems.length > 0 && <div role="alert" className="text-[12px] text-critical-text flex flex-col gap-0.5">{problems.map((m) => <span key={m}>{m.includes('規則 5.08') ? m : `${m}，請調整跑者去向`}</span>)}</div>}
                {!problems.length && thirdWarn && <p role="status" className="text-[12px] text-warning-text">{thirdWarn}</p>}
                {!problems.length && ruleWarns.map((m) => <p key={m} role="status" className="text-[12px] text-warning-text">{m}</p>)}
                {walkOff && <p role="status" className="text-[13px] font-semibold text-ink">再見！比賽在致勝的那一分回來時結束：只算到這一分，安打照致勝跑者推進的壘數記（規則 9.06(f)）</p>}
                <label className="flex items-center gap-2 text-[12px] text-ink-2">備註<Input aria-label="這個打席的備註" value={plan.note ?? ''} maxLength={200} onChange={(e) => setPlan({ ...plan, note: e.target.value })} placeholder="選填，例如強襲投手、裁判改判" className="flex-1 min-w-0" /></label>
                <div className="flex items-center gap-4 flex-wrap">
                  {(
                    <div className="inline-flex items-center gap-2 text-[13px]"><span className="text-ink-2">{side === 'us' ? '打點' : t('對方打點')}</span>
                      <button type="button" onClick={() => { setRbiTouched(true); setPlan({ ...plan, rbi: Math.max(0, plan.rbi - 1) }) }} className="size-9 rounded-[6px] border border-border hover:bg-surface-2 cursor-pointer">−</button>
                      <span className="tnum font-semibold w-4 text-center">{plan.rbi}</span>
                      <button type="button" onClick={() => { setRbiTouched(true); setPlan({ ...plan, rbi: plan.rbi + 1 }) }} className="size-9 rounded-[6px] border border-border hover:bg-surface-2 cursor-pointer">＋</button>
                    </div>
                  )}
                  {runCalls.length > 0 && (
                    <div className="flex flex-col gap-1.5 min-w-0">
                      <span className="text-[12px] text-ink-2">失分（依規則判定，點一下可改）</span>
                      <div className="flex flex-wrap gap-1.5">
                        {runCalls.map((c) => (
                          <button key={c.key} type="button" aria-pressed={c.earned} title={c.why} onClick={() => setPlan({ ...plan, earnedBy: { ...plan.earnedBy, [c.key]: !c.earned } })}
                            className={cx('h-9 px-3 rounded-full border text-[12px] font-medium cursor-pointer', c.earned ? 'border-border bg-surface text-ink' : 'border-[color-mix(in_srgb,var(--warning)_55%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-ink')}>
                            {c.name}：{c.earned ? '自責分' : '非自責分'}{c.byHand ? '（手動）' : ''}
                          </button>
                        ))}
                      </div>
                      {runCalls.filter((c) => !c.earned && c.why && !c.byHand).map((c) => <span key={c.key} className="text-[11px] text-muted">{c.name} 非自責：{c.why}</span>)}
                    </div>
                  )}
                </div>
                {/* the summary and 送出 stay in reach at the bottom of the screen while the details are filled in (2026-12-22: they
                    sat inside the row above, which let them stick to nothing — on a phone, an iPad on its side or under
                    大字 the button was a scroll away on every plate appearance) */}
                <div className="sticky bottom-[calc(0px-var(--shift,0px))] z-10 -mx-3 md:-mx-4 -mb-3 md:-mb-4 px-3 md:px-4 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] rounded-b-[var(--radius-sm)] bg-surface border-t border-border flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                  <div className="min-w-0 sm:flex-1">
                    <p className="text-[12px] text-ink-2 truncate" aria-live="polite">{planSummary}</p>
                    {(needBall || needErrBy) && <span id="pa-missing" className="text-[12px] font-medium text-ink-2 flex flex-col">{[missingBattedBallText(missingBall), needErrBy ? '還沒點誰失誤' : ''].filter(Boolean).map((t) => <span key={t}>{t}</span>)}</span>}
                  </div>
                  <Button variant="primary" size="lg" onClick={confirm} disabled={problems.length > 0 || needBall || needErrBy} aria-describedby={needBall || needErrBy ? 'pa-missing' : undefined} className="max-sm:w-full sm:shrink-0">{willEnd ? '送出並結束半局' : '送出這個打席'}</Button>
                </div>
              </div>
            )}
          </Card>
          {secondary}
        </div>

        <div className="xl:col-span-4 [@media_(orientation:landscape)_and_(max-height:520px)]:col-span-4 flex flex-col gap-4 md:gap-5 min-w-0">
          <Card still title="逐打席" action={<Tabs size="sm" aria-label="紀錄" value={logTab} onChange={setLogTab} items={[{ value: 'bat', label: '打擊', count: state.batting.length }, { value: 'pit', label: '投球', count: state.pitching.length }]} />} flush>
            <div className="max-h-[420px] overflow-y-auto">
              {logTab === 'bat' ? <BattingPlayByPlay pas={state.batting} onOpen={(i) => setFixPa({ side: 'bat', i })} /> : <PitchingPlayByPlay pas={state.pitching} onOpen={(i) => setFixPa({ side: 'pit', i })} />}
            </div>
            {logTab === 'pit' && state.pitching.some((p) => p.code === 'R' || p.code === 'ER') && (
              <div className="px-4 py-2.5 border-t border-border text-[12px] text-ink-2 flex flex-wrap gap-2 items-center">
                <span>失分性質：</span>
                {state.pitching.map((p, i) => (p.code === 'R' || p.code === 'ER') ? <button key={i} type="button" onClick={() => apply((s) => toggleEarned(s, i))} title={liveCalls.get(i)?.why ?? '點一下切換自責／非自責'} className="h-7 px-2 rounded-[6px] border border-border hover:bg-surface-2 cursor-pointer tnum">{p.inning} 局 {p.runner || p.oppBatter || `${p.oppOrder} 棒`}：<span className="font-medium text-ink">{p.code === 'ER' ? '自責' : '非自責'}</span></button> : null)}
              </div>
            )}
          </Card>
          <Card still title={intra ? `${names.us}打線` : '打線'} subtitle="點棒次可跳到該打者" flush>
            <ul className="divide-y divide-[var(--border)]">
              {state.lineup.map((l, i) => (
                <li key={i}>
                  <button type="button" onClick={() => { if (i !== state.slot) act((s) => setSlot(s, i)) }} className={cx('w-full flex items-center gap-3 px-4 py-2 text-left cursor-pointer', i === state.slot && side === 'us' ? 'bg-surface-2' : 'hover:bg-surface-2/60')}>
                    <PlateBadge size={28} active={i === state.slot}>{i + 1}</PlateBadge>
                    <span className="text-[13px] font-medium text-ink flex-1 truncate">{l.name}</span>
                    {/* while we field, the position each one stands at now (an error there is his) */}
                    <span className={cx('text-[12px] tnum shrink-0', side === 'opp' ? 'h-6 px-2 inline-flex items-center rounded-full border border-border text-ink font-medium' : 'text-muted')}>{side !== 'opp' ? l.pos : l.pos === 'PH' || l.pos === 'PR' || !l.pos ? <span className="text-warning-text">{l.pos === 'PR' ? '代跑' : l.pos === 'PH' ? '代打' : '—'}・沒守位</span> : `守 ${posNum(l.pos)}`}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="px-4 py-2.5 border-t border-border text-[12px] text-ink-2 flex items-center justify-between">
              <span>投手 <span className="font-medium text-ink">{state.pitcher}</span></span>
              {side === 'opp' && <button type="button" onClick={() => act((s) => setOppOrder(s, s.oppOrder + 1))} className="h-9 pointer-fine:h-7 underline underline-offset-2 hover:text-ink cursor-pointer">跳過對方這棒</button>}
            </div>
          </Card>
          {other && (
            <Card still title={`${names.opp}打線`} subtitle={`換人在「${names.opp}${theyBat ? '代打／換人' : '換投／換人'}」`} flush>
              <ul className="divide-y divide-[var(--border)]">
                {other.lineup.map((l, i) => l.name ? (
                  <li key={i} className={cx('flex items-center gap-3 px-4 py-2', i === state.oppOrder - 1 && theyBat && 'bg-surface-2')}>
                    <PlateBadge size={28} active={i === state.oppOrder - 1}>{i + 1}</PlateBadge>
                    <span className="text-[13px] font-medium text-ink flex-1 truncate">{l.name}</span>
                    <span className="text-[12px] text-muted tnum shrink-0">{l.pos}</span>
                  </li>
                ) : null)}
              </ul>
              <div className="px-4 py-2.5 border-t border-border text-[12px] text-ink-2">投手 <span className="font-medium text-ink">{other.pitcher}</span></div>
            </Card>
          )}
        </div>
      </div>

      <RunnerSheet open={runnerOpen && offRunners.length > 0} onClose={() => setRunnerOpen(false)} runners={state.runners} side={side} picked={runnerPick} onPick={setRunnerPick} fielders={fielders}
        context={`${state.outs} 出局・${state.pitches.length ? `第 ${state.pitches.length} 球後` : '第一球前'}`}
        onEvent={(r, ev, errBy, outAt) => { act((s) => runnerEvent(s, r.row, r.side, ev, undefined, errBy, outAt)); setRunnerOpen(false) }}
        onAll={allUp}
        oppPinch={side === 'opp' ? { names: theirBatters ? theirBatters.names : oppPinchNames, onPinch: (r, name) => { act((s) => (s.intra ? intraSub(s, theirSlotOfRunner(r), name, 'PR') : pinchRunOpp(s, r.row, name))); setRunnerOpen(false) } } : undefined}
        pinch={side === 'us' ? { names: batterCands.names, disabled: batterCands.disabled, tag: batterCands.tag, can: (r) => slotOfRunner(r) >= 0, onPinch: (r, name) => { act((s) => substitute(s, slotOfRunner(r), name, 'PR')); setRunnerOpen(false) }, onCourtesy: (r, name) => { act((s) => courtesyRunner(s, r.row, name)); setRunnerOpen(false) } } : undefined} />
      <SubSheet open={tool !== 'none'} onClose={() => setTool('none')} mode={tool === 'pitcher' ? 'pitcher' : 'lineup'} onMode={(m) => openTool(m)} state={state} side={side}
        batters={batterCands} pitchers={pitcherCands} pitchCount={pitchCount} pitchTone={(n) => (n >= params.pitchMax ? 'critical' : n >= params.pitchWarn ? 'warning' : 'ok')} restNote={(n) => restNotes.get(n)}
        sub={sub} setSub={setSub} onPickPos={pickSubPos} canSub={canSub} onConfirmSub={confirmSub} fieldPos={fieldPos}
        newPitcher={newPitcher} setNewPitcher={setNewPitcher} pitcherHint={pitcherHint} onConfirmPitcher={() => { if (newPitcher) { act((s) => changePitcher(s, newPitcher)); setNewPitcher(''); setTool('none') } }}
        extras={toolExtras} />
      {other && theirBatters && theirPitchers && (
        <SubSheet open={theirTool !== 'none'} onClose={() => setTheirTool('none')} mode={theirTool === 'pitcher' ? 'pitcher' : 'lineup'} onMode={(m) => openTheirs(m)} state={other} side={theyBat ? 'us' : 'opp'} title={names.opp}
          batters={theirBatters} pitchers={theirPitchers} pitchCount={theirCounts} pitchTone={(n) => (n >= params.pitchMax ? 'critical' : n >= params.pitchWarn ? 'warning' : 'ok')}
          sub={theirSub} setSub={setTheirSub} onPickPos={pickTheirPos} canSub={canTheirSub} fieldPos={theirFieldPos}
          onConfirmSub={() => { if (!canTheirSub) return; act((s) => intraSub(s, theirSub.slot, theirSub.name, theirSub.pos)); setTheirTool('none') }}
          newPitcher={theirNewPitcher} setNewPitcher={setTheirNewPitcher} pitcherHint={null}
          onConfirmPitcher={() => { if (theirNewPitcher) { act((s) => intraPitcher(s, theirNewPitcher)); setTheirNewPitcher(''); setTheirTool('none') } }}
          extras={<span>{names.opp}的球員可以自由替換、再上場；{names.us}的人不會出現在這裡</span>} />
      )}
      <OppPitcherSheet open={oppPitcherOpen} onClose={() => setOppPitcherOpen(false)} current={state.oppPitcher} options={oppOptions} earlierRows={halfRowsWithoutOpp} quickChange={oppQuick}
        stintRows={state.oppPitcher ? state.batting.slice(oppStintStart(state.batting, state.oppPitcher, state.oppPitcherFrom)).filter(isPA).length : 0}
        onConfirm={(p) => act((s) => setOppPitcher(s, p))} onCorrect={(p) => act((s) => correctOppPitcher(s, p))} />
      {state.oppNames && <OppLineupSheet open={oppLineupOpen} onClose={() => setOppLineupOpen(false)} lineup={state.oppLineup ?? Array(9).fill('')} count={oppCycle(state)} current={state.oppOrder} names={oppNameList} last={lastOpp} opponent={state.game.opponent}
        onDone={(names) => act((s) => setOppLineup(s, names))} />}
      {/* (at the top: at the bottom it covered 跑者去向 and 送出) */}
      <Toast toast={toast} onDone={() => setToast(null)} placement="top" ms={3500} />
      <SpeedPad at={speedAt !== null && speedAt < state.pitches.length ? speedAt : null} state={state} onClose={() => setSpeedAt(null)} onSave={(at, kmh) => { apply((s) => setSpeed(s, at, kmh)); setSpeedAt(null) }} />
      <LiveEditSheet target={fixPa} state={state} roster={editNames} onClose={() => setFixPa(null)}
        onSave={(next) => { apply(() => next); setFixPa(null); setToast({ id: Date.now(), text: '已修改這個打席' }) }} />
    </div>
  )
}


/**
 * 逐打席 → a plate appearance already sent, opened in the full 修改資料 panel (逐球、結果、跑者、落點…) while the game goes
 * on. Saving hands the rows to record/liveEdit, which works the half being played out again (outs, runners) and refuses
 * a change that would end it or break a finished one — the editor shows why and stays open.
 */
function LiveEditSheet({ target, state, roster, onClose, onSave }: { target: { side: 'bat' | 'pit'; i: number } | null; state: RecordState; roster: string[]; onClose: () => void; onSave: (next: RecordState) => void }) {
  return (
    <Sheet open={!!target} onClose={onClose} ariaLabel="修改這個打席" side="bottom" desktopFrom="sm" panelClassName="sm:max-w-3xl" contentClassName="record-zoom">
      {target && (
        <div className="p-4 sm:p-5 flex flex-col gap-3">
          <p className="text-[12px] text-muted leading-relaxed">比賽進行中：可以改逐球、結果、跑者、落點。改到現在這個半局的話，出局數和壘上會跟著重算；會讓這個半局變成三出局的改法不能存，請用「復原」或比賽結束後到「修改資料」。</p>
          <GameEditor live={{ side: target.side, index: target.i }} initial={{ game: state.game, batting: state.batting, pitching: state.pitching, fielding: [] }} roster={roster}
            onSave={(e) => onSave(applyLiveEdit(state, e.batting, e.pitching))} onCancel={onClose} onDelete={() => undefined} />
        </div>
      )}
    </Sheet>
  )
}

/** 紀錄球速 on this device: { us, opp } */
const SPEED_KEY = 'bafin.record.speed'
/**
 * 先點擊球 (record/infer): 落點／軌跡／強度, the calls the screen cannot see (失誤, 界外, 場地二安), then where the batter
 * ended up — that last tap works the result out. The runners are set in the result's own panel, which picks again.
 */
const PITCH_NAME: Record<string, string> = { B: '壞球', S: '好球', CS: '好球（未揮）', SS: '揮空', F: '界外', IP: '擊進場內', T: '擦棒被捕', HP: '觸身', CI: '捕手妨礙' }
/**
 * 紀錄球速: the number pad after a pitch. Digits, ⌫ and ✓ (always ✓ to send); 跳過 leaves the pitch without a speed. The
 * last speed this pitcher threw is shown next to it, so a typo stands out.
 */
function SpeedPad({ at, state, onClose, onSave }: { at: number | null; state: RecordState; onClose: () => void; onSave: (at: number, kmh: number | null) => void }) {
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => { setText(''); setMsg(null) }, [at])
  // the last speed of this pitcher: earlier in this plate appearance, else his last plate appearance with one
  const last = useMemo(() => {
    if (at === null) return undefined
    const now = (state.speeds ?? []).slice(0, at).filter((v): v is number => v !== null).at(-1)
    if (now) return now
    const ours = offense(state) === 'opp'
    const rows = ours ? state.pitching.filter((p) => p.pitcher === state.pitcher) : state.batting
    for (let k = rows.length - 1; k >= 0; k--) { const v = (rows[k].speeds ?? []).filter((x): x is number => x !== null).at(-1); if (v) return v }
    return undefined
  }, [at, state])
  const press = (d: string) => { setMsg(null); setText((t) => (t.length >= 3 ? t : t + d)) }
  const send = () => {
    if (at === null) return
    if (!text) { onSave(at, null); return }
    const n = Number(text)
    if (n < SPEED_MIN || n > SPEED_MAX) { setMsg(`球速要在 ${SPEED_MIN}～${SPEED_MAX} 公里之間`); return }
    onSave(at, n)
  }
  const key = 'h-14 rounded-[10px] border border-border bg-surface text-[22px] font-semibold text-ink tnum hover:bg-surface-2 active:scale-[0.98] cursor-pointer'
  return (
    <Sheet open={at !== null} onClose={onClose} ariaLabel="輸入球速" side="bottom" desktopFrom="never" contentClassName="record-zoom">
      {at !== null && (
        <div className="p-4 flex flex-col gap-3 max-w-sm mx-auto w-full">
          <div className="flex items-baseline justify-between gap-3">
            <div className="text-[14px] text-ink-2">第 {at + 1} 球・{PITCH_NAME[state.pitches[at]] ?? state.pitches[at]}{offense(state) === 'opp' ? `・${state.pitcher}` : '・對方投手'}</div>
            {last && <div className="text-[12px] text-muted tnum">上一球 {last}</div>}
          </div>
          <div aria-live="polite" className="h-14 rounded-[10px] bg-surface-2 flex items-center justify-center text-[30px] font-bold tnum text-ink">{text || <span className="text-muted text-[16px] font-normal">幾公里？</span>}{text && <span className="text-[14px] font-normal text-muted ml-1">km/h</span>}</div>
          {msg && <p role="alert" className="text-[12px] text-critical-text text-center">{msg}</p>}
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="球速數字鍵盤">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} type="button" className={key} onClick={() => press(d)}>{d}</button>)}
            <button type="button" className={key} aria-label="刪一個數字" onClick={() => { setMsg(null); setText((t) => t.slice(0, -1)) }}>⌫</button>
            <button type="button" className={key} onClick={() => press('0')}>0</button>
            <button type="button" className="h-14 rounded-[10px] bg-ink text-bg text-[22px] font-semibold hover:opacity-90 active:scale-[0.98] cursor-pointer" aria-label="確定" onClick={send}>✓</button>
          </div>
          <button type="button" onClick={() => onSave(at, null)} className="h-10 rounded-[10px] text-[13px] text-ink-2 hover:text-ink hover:bg-surface-2 cursor-pointer">沒測到，跳過</button>
        </div>
      )}
    </Sheet>
  )
}

/** 預定局數: 1 to 12 innings. */
const INNINGS_CHOICES = Array.from({ length: 12 }, (_, k) => ({ value: String(k + 1), label: `${k + 1} 局` }))

/** 內滾／犧觸 that put a runner out instead of the batter: 野選 (Live › setDest). */
const FC_FROM = new Set(['內滾', '犧觸'])
/** 外飛／界外飛 (caught: the batter out) and a runner scoring on it, with fewer than two out: a 犧飛 (rule 9.08(d)) */
const SF_FROM = new Set(['外飛', '界外飛'])
/** caught flies: the batter is out (setDest will not put him on a base) */
const FLY_CAUGHT = new Set(['外飛', '內飛', '界外飛'])

function DestRow({ label, value, onChange, min, batter, extra, mistake, outAt }: { label: string; value: Dest; onChange: (d: Dest) => void; min: number; batter?: boolean; extra?: ReactNode; mistake?: { on: boolean; set: (on: boolean) => void }; /** 壘死: 死在哪個壘包 (shown while `show`) */ outAt?: { show: boolean; value: OutAt; set: (a: OutAt) => void; name: string } }) {
  // a runner put out on the bases is 壘死 (the batter: 出局); 「自己跑壘失誤」 next to it says it was his own mistake
  type Opt = { v: Dest; l: string }
  const opts: Opt[] = [{ v: 'out', l: batter ? '出局' : '壘死' }, { v: 1, l: '1B' }, { v: 2, l: '2B' }, { v: 3, l: '3B' }, { v: 'home', l: '得分' }]
  const isOn = (o: Opt) => value === o.v
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-[13px] text-ink w-[132px] truncate">{label}</span>
      <div className="inline-flex rounded-[var(--radius-sm)] bg-surface p-0.5 gap-0.5 border border-border flex-wrap">
        {opts.filter((o) => batter || o.v === 'out' || o.v === 'home' || (typeof o.v === 'number' && o.v >= min)).map((o) => (
          <button key={o.l} type="button" aria-pressed={isOn(o)} onClick={() => (o.v === 'out' && mistake ? mistake.set(false) : onChange(o.v))}
            title={o.v === 'out' && !batter ? '在壘上出局（被封殺、刺殺、觸殺）' : undefined}
            className={cx('h-11 pointer-fine:h-8 min-w-11 pointer-fine:min-w-0 px-2.5 rounded-[6px] text-[13px] pointer-fine:text-[12px] font-medium cursor-pointer', isOn(o) ? 'bg-ink text-bg' : 'text-ink-2 hover:text-ink hover:bg-surface-2', o.v === 'out' && !isOn(o) && 'text-critical-text')}>{o.l}</button>
        ))}
      </div>
      {mistake && value === 'out' && (
        <button type="button" aria-pressed={mistake.on} onClick={() => mistake.set(!mistake.on)} title="衝過頭、飛球回不去被雙殺、離壘被觸殺這種自己跑壞的才勾；被封殺、刺殺不勾"
          className={cx('h-9 pointer-fine:h-8 px-2.5 rounded-full border text-[12px] font-medium cursor-pointer inline-flex items-center gap-1.5', mistake.on ? 'border-critical text-critical-text bg-[color-mix(in_srgb,var(--critical)_10%,transparent)]' : 'border-border text-ink-2 hover:text-ink hover:bg-surface-2')}>
          <span aria-hidden className={cx('size-3.5 rounded-[3px] border inline-flex items-center justify-center text-[10px] leading-none', mistake.on ? 'border-critical bg-critical text-bg' : 'border-border')}>{mistake.on ? '✓' : ''}</span>自己跑壘失誤
        </button>
      )}
      {extra}
      {outAt?.show && value === 'out' && <OutAtChips value={outAt.value} onPick={outAt.set} name={outAt.name} />}
    </div>
  )
}

/**
 * The recorder decides which progress goes on: this device's is behind the cloud's, another device went on with the game,
 * or finished it there. Nothing syncs from here until one is picked, and nothing is lost meanwhile.
 */
function StaleCard({ stale, state, played, onTakeOver, onDrop, onReplace, onApart }: { stale: StaleDraft; state: RecordState; /** the cloud has plate appearances of the game */ played: boolean; onTakeOver: () => void; onDrop: () => void; onReplace: () => void; /** it is another game: keep both */ onApart: () => void }) {
  const { why, head, onlyHere } = stale
  const when = (v: string) => new Date(v).toLocaleString('zh-TW')
  const unsent = onlyHere > 0 && <>，<span className="font-medium text-ink">{onlyHere < stale.draftPAs ? <>其中 <span className="tnum">{onlyHere}</span> 個還沒上傳</> : '都還沒上傳'}</span></>
  const here = <>這台裝置的進度：第 <span className="tnum">{state.inning}</span> 局{state.half === 'top' ? '上' : '下'}、<span className="tnum">{stale.draftPAs}</span> 個打席{unsent}{state.updatedAt ? `，最後修改 ${when(state.updatedAt)}` : ''}。</>
  // (what is there may be another game: who it is against, and how far it is)
  const there = (stale.vs || stale.cloudPAs > 0) && <>雲端的這場：{stale.vs ? `vs ${stale.vs}、` : ''}<span className="tnum">{stale.cloudPAs}</span> 個打席。</>
  // nothing that is on this device alone goes without a question, and a button that loses it is not the one that stands out
  const main = onlyHere ? 'outline' as const : 'primary' as const
  const sure = (then: () => void) => () => { if (!onlyHere || window.confirm(`這台有 ${onlyHere} 個打席還沒上傳，這樣做就沒有了，找不回來。確定？`)) then() }
  const what = why === 'more' ? `確定用這台的 ${stale.draftPAs} 個打席取代雲端的 ${stale.cloudPAs} 個打席？雲端多出來的紀錄會不見。`
    : `確定用這台的進度（${stale.draftPAs} 個打席）繼續？${why === 'other' ? '另一台裝置之後記的會不見。' : stale.cloudPAs ? `雲端已經結束的那場（${stale.cloudPAs} 個打席、勝敗投、結束時間）會被換掉。` : ''}`
  const replace = <Button variant="outline" size="sm" onClick={() => { if (window.confirm(what)) onReplace() }}>{why === 'ended' || stale.own ? '用這台繼續記' : '用這台的進度取代雲端'}</Button>
  // (a second game of the day started on a device that had not heard of the first: the same number, two games)
  const apart = stale.fresh && (stale.cloudPAs > 0 || !!head) && <Button variant="outline" size="sm" onClick={onApart}>這是另一場，兩場都留</Button>
  if (why === 'other') return (
    <Card title="另一台裝置接著記了這場" subtitle={`${state.game.date} vs ${state.game.opponent}`}>
      <div className="flex flex-col gap-3 text-[13px] text-ink-2 leading-relaxed">
        <p>雲端的進度是另一台裝置{head?.by ? `（${head.by}）` : ''}存的{head ? <>，最後更新 <span className="font-medium text-ink tnum">{when(head.at)}</span></> : null}。同一場比賽一次只能用一台裝置記：這台先停下來，不會蓋掉那一份。</p>
        <p>{here}{there}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant={main} size="sm" icon={<CloudDownload />} onClick={sure(onTakeOver)}>接續另一台的紀錄</Button>
          {apart}
          {replace}
          <Button variant="ghost" size="sm" onClick={sure(onDrop)}>不在這台記了</Button>
        </div>
      </div>
    </Card>
  )
  if (why === 'ended') return (
    <Card title="這場已經在另一台裝置結束" subtitle={`${state.game.date} vs ${state.game.opponent}`}>
      <div className="flex flex-col gap-3 text-[13px] text-ink-2 leading-relaxed">
        <p>雲端已經沒有這場進行中的紀錄：另一台裝置按了「結束比賽」，或放棄、刪掉了進度。這台先停下來，不會把比賽改回進行中。</p>
        <p>{here}{there}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant={main} size="sm" onClick={sure(onDrop)}>不在這台記了</Button>
          {played && <Button variant="outline" size="sm" to={`/games?game=${encodeURIComponent(state.game.id)}`}>看這場的成績</Button>}
          {apart}
          {replace}
        </div>
      </div>
    </Card>
  )
  if (stale.own) return (
    <Card title={`雲端比這台多 ${stale.cloudPAs - stale.draftPAs} 個打席`} subtitle={`${state.game.date} vs ${state.game.opponent}`}>
      <div className="flex flex-col gap-3 text-[13px] text-ink-2 leading-relaxed">
        <p>多的可能是在「修改資料」加的。比賽中沒辦法收進這台：先用這台繼續記，比賽結束後再到「修改資料」補一次。</p>
        <p>{here}</p>
        <div className="flex flex-wrap gap-2">
          {replace}
          <Button variant="outline" size="sm" to={`/games?game=${encodeURIComponent(state.game.id)}`}>看雲端的這場</Button>
          <Button variant="ghost" size="sm" onClick={sure(onDrop)}>不在這台記了</Button>
        </div>
      </div>
    </Card>
  )
  return (
    <Card title="這份紀錄進度比雲端舊" subtitle={`${state.game.date} vs ${state.game.opponent}`}>
      <div className="flex flex-col gap-3 text-[13px] text-ink-2 leading-relaxed">
        <p>這台裝置留著這場的一份紀錄進度（<span className="tnum">{stale.draftPAs}</span> 個打席{unsent}{state.updatedAt ? `，最後修改 ${when(state.updatedAt)}` : ''}），但雲端這場{stale.vs ? `（vs ${stale.vs}）` : ''}已經有 <span className="font-medium text-ink tnum">{stale.cloudPAs}</span> 個打席。為了不蓋掉雲端的紀錄，這份進度沒有同步。</p>
        <p>通常是以前開始記、後來沒記完的舊進度：選「丟掉這份舊進度」就好，雲端的紀錄不受影響。</p>
        <div className="flex flex-wrap gap-2">
          <Button variant={main} size="sm" onClick={sure(onDrop)}>丟掉這份舊進度</Button>
          {head && <Button variant="outline" size="sm" icon={<CloudDownload />} onClick={sure(onTakeOver)}>接續雲端的進度</Button>}
          {apart}
          {replace}
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------ page */
const LARGE_KEY = 'bafin.record.large'
const SAVE_FAILED = '自動儲存失敗'
const OPP_NAMES_KEY = 'bafin.record.oppNames'
/** which progress a 結束比賽 form was filled in on (record/draft KeptFinish), and who is ahead in it */
const finishAt = (s: RecordState) => ({ id: s.game.id, at: s.updatedAt ?? '', n: s.batting.length + s.pitching.length })
const ahead = (s: RecordState): number => { const { us, opp } = score(s); return Math.sign(us - opp) }
const KEEP_HERE = '可以先存在這台裝置：回到有網路的地方再打開網站，就會自動上傳。'

/**
 * 紀錄比賽. /record?practice=1 is 練習紀錄: the same screen with its own progress on this device (PRACTICE_KEY), never
 * synced, saved or shown on 即時比分, and open without signing in. Not in an archived copy of the site. The key remounts
 * the screen, so the two progresses and their undo histories never mix.
 */
const onNetChange = (fn: () => void) => { window.addEventListener('online', fn); window.addEventListener('offline', fn); return () => { window.removeEventListener('online', fn); window.removeEventListener('offline', fn) } }

export function RecordPage() {
  const [params] = useSearchParams()
  const practice = !ARCHIVE && params.get('practice') === '1'
  return <RecordScreen key={practice ? 'practice' : 'game'} practice={practice} />
}

function RecordScreen({ practice }: { practice: boolean }) {
  const navigate = useNavigate()
  const cloud = useDataStore((s) => s.cloud)
  const saveGame = useDataStore((s) => s.saveGame)
  const dayRosterSupported = useDataStore((s) => s.dayRosterSupported)
  const recordFields = useDataStore((s) => s.recordFields)
  // (a practice touches no cloud: it asks for the 對方投手 whatever the database has)
  const oppHandOn = practice || !cloud.configured || recordFields.oppPitcher
  // 對方打者左右打: only asked once the cloud can store it (the 2026-10-16 migration); before it, not shown at all
  const oppBatsOn = practice || !cloud.configured || recordFields.oppBats
  const draftKey = practice ? PRACTICE_KEY : DRAFT_KEY
  const [state, setState] = useState<RecordState | null>(() => readDraft(draftKey))
  // (a play half filled in belongs to the game it was opened on: another progress starts a sheet of its own)
  const [sheet, setSheet] = useState(0)
  // practising while a real game is in progress on this device: say it is left alone
  const [realDraft] = useState(() => (practice ? readDraft(DRAFT_KEY) : null))
  const [history, setHistory] = useState<RecordState[]>([])
  const [finish, setFinish] = useState<FinishForm | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)
  // 結束比賽 is taking long: the game may as well wait on this device (先存在這台)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!finishing) return
    const t = window.setTimeout(() => setSlow(true), navigator.onLine === false ? 0 : 5000)
    return () => { window.clearTimeout(t); setSlow(false) }
  }, [finishing])
  // (kept next to the progress: a page dropped by the phone, or closed because nothing went out, asked for all of it again)
  useEffect(() => {
    if (!finish || !state || practice) return
    keepFinish({ ...finishAt(state), form: finish, ...(readFinish(state.game.id, draftKey)?.lead === undefined ? {} : { lead: ahead(state) }) }, draftKey)
  }, [finish, state, practice, draftKey])
  /** how many games were put aside from this page: a 結束比賽 still under way sees by it that its game is one of them */
  const asides = useRef(0)
  const [signIn, setSignIn] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [autoSaved, setAutoSaved] = useState<string | null>(null)
  // why the last automatic save did not go through (null: it did)
  const [saveFailed, setSaveFailed] = useState<string | null>(null)
  const noNet = useSyncExternalStore(onNetChange, () => navigator.onLine === false)
  // focus mode: the live sheet fills the screen (real fullscreen where the browser allows it; iPhones just get the overlay)
  const [focus, setFocus] = useState(false)
  const toggleFocus = () => {
    if (!focus) { setFocus(true); void document.documentElement.requestFullscreen?.().catch(() => undefined) }
    else { setFocus(false); if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }
  }
  useEffect(() => {
    const onChange = () => { if (!document.fullscreenElement) setFocus(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && focus && !document.fullscreenElement) setFocus(false) }
    document.addEventListener('fullscreenchange', onChange); window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('fullscreenchange', onChange); window.removeEventListener('keydown', onKey) }
  }, [focus])
  useEffect(() => { if (!state && focus) setFocus(false) }, [state, focus])
  // 大字: the recording screen and its sheets one size up (for sunlight), remembered on this device
  const [large, setLarge] = useState(() => { try { return localStorage.getItem(LARGE_KEY) === '1' } catch { return false } })
  const toggleLarge = () => setLarge((v) => { try { localStorage.setItem(LARGE_KEY, v ? '0' : '1') } catch { /* storage unavailable */ } return !v })
  const recording = !!state
  useEffect(() => {
    document.documentElement.classList.toggle('record-large', large && recording)
    return () => document.documentElement.classList.remove('record-large')
  }, [large, recording])
  // 1) every change is written to this device immediately (survives refresh, closing the tab, the phone dying);
  // if the browser refuses (storage full), the cloud copy of the stats is only a cache: drop it and try again
  const [localOk, setLocalOk] = useState(true)
  // The device keeps one progress, whichever tab of the site it is recorded in. `words`: how it read when this page last wrote
  // it or took it over. Any others there are another tab's, put there since: this page goes on with those, and never writes its
  // own over them (2026-12-23: an old page touched once put its game over the one opened in the other tab, which then
  // went on with the old one too: that game was gone)
  const [opened] = useState(() => draftText(draftKey))
  const words = useRef(opened)
  const stored = useRef(state)   // (the state those words stand for)
  const kept = useRef(true)      // what this page shows is on the device too
  const theirs = (): RecordState | null => { const t = draftText(draftKey); return t !== words.current ? parseDraft(t) : null }
  // (what the other tab went on with is its to send: from here only once the recorder comes to this page)
  const borrowed = useRef<RecordState | null>(null)
  const [lent, setLent] = useState<RecordState | null>(null)
  const lend = (s: RecordState | null) => { borrowed.current = s; setLent(s) }
  /** true: another tab has gone on with the game or with another one, and this page with it — or it finished this one, put
   *  it aside or gave it up, and this page let go of it. Not while 結束比賽 is being saved, nor with a game the device had
   *  no room for: that one is nowhere else. */
  const followTab = (): boolean => {
    if (closing.current || !kept.current) return false
    const was = latest.current, now = theirs()
    if (now) {
      words.current = draftText(draftKey); stored.current = now
      lend(now); adopt(now)
      if (was && was.startedAt !== now.startedAt) setMsg(`這台裝置的另一個分頁正在記 ${md(now.game.date)} vs ${now.game.opponent}，這裡跟著換過來。`)
      return true
    }
    if (!was || words.current === null || draftText(draftKey) !== null || !isGone(was)) return false
    words.current = null; latest.current = null
    rereadSeen(); forgetCloud(); setState(null); setHistory([]); setFinish(null); setSaveFailed(null); setMsg(null)
    return true
  }
  /** this page's progress off the device (another tab's stays) */
  const clearDraft = () => {
    if (theirs()) return
    if (latest.current ?? state) markGone((latest.current ?? state)!)
    writeDraft(null, draftKey); words.current = null
  }
  useEffect(() => {
    // (what was replaced since it was drawn is not written, nor what is there already: two taps in the other window in one
    // breath, and the first one written again here went over the second)
    if (state !== latest.current) return
    if (state && state === stored.current && draftText(draftKey) === words.current) { kept.current = true; setLocalOk(true); return }
    if (followTab() || theirs()) return
    let ok = writeDraft(state, draftKey)
    if (!ok && cloud.configured && !practice) { keepBase(null); dropCloudCache(); ok = writeDraft(state, draftKey) }
    const there = draftText(draftKey)
    if (state && there === null) ok = false   // (a browser that takes it and keeps nothing)
    if (ok) { words.current = there; stored.current = state }
    kept.current = ok
    setLocalOk(ok)
  }, [state, cloud.configured, draftKey, practice]) // eslint-disable-line react-hooks/exhaustive-deps
  // 2) in cloud mode every change is pushed a moment later: the progress (record_drafts: other devices and the 即時比分
  // page see the count and the runners) each time, the game's rows (the stats everyone loads) only when they changed
  const latest = useRef(state)
  latest.current = state
  const rowsSaved = useRef('')
  // what this device knows of the cloud's rows (record/oneDevice): what another device changed since is taken in before
  // the next save (record/outsideEdits), so a 球速 typed in 修改資料 on a second device is not written over — and what
  // this one sent itself is never taken for such a change, also when the answer to it got lost
  const cloudRows = useRef<CloudRows | null>(null)
  const setCloudRows = (id: string | null, known: CloudGame | null = null, lost: CloudGame | null = null) => { cloudRows.current = id && (known || lost) ? { id, known, lost } : null; keepBase(cloudRows.current) }
  const knownRows = (id: string) => (cloudRows.current?.id === id ? cloudRows.current : null)
  const syncing = useRef<Promise<boolean> | null>(null)
  const again = useRef(false)
  const [synced, setSynced] = useState<string | null>(null)   // updatedAt of the last state fully in the cloud
  // 比賽推播通知: once a change is in the cloud, 開打 (a new game) or 得分 goes to the devices that asked (record/pushEvents)
  const pushSeen = useRef<PushSeen | null>(null)
  useEffect(() => {
    const s = latest.current
    if (!synced || !s || practice || s.practice || !cloud.configured) return
    const r = pushNews(pushSeen.current, s)
    pushSeen.current = r.seen
    for (const m of r.messages) void sendPush(m)
  }, [synced, practice, cloud.configured])
  // A progress this page has not written yet (left on this device, or a cloud draft) never replaces a game the cloud
  // has more plate appearances of: an old practice left on a phone wiped the 9/28 game that way (2026-10-08).
  // Nor does one that another device has gone on from (record/oneDevice, 2026-12-22): that is looked up in the cloud
  // before each save of the rows, and the progress itself only replaces the copy this device wrote last. The recorder
  // then decides (stale), and nothing syncs meanwhile.
  const trustedFor = useRef<string | null>(null)
  const [stale, setStale] = useState<StaleDraft | null>(null)
  // 「用這台的進度取代雲端」: the next save goes through, whatever the cloud holds
  const overrule = useRef(false)
  /** what this page knows of the cloud's copy, forgotten: another game starts, or this one's progress was replaced (a
   *  save still under way then belongs to the progress before it: `round`) */
  const round = useRef(0)
  const forgetCloud = () => { round.current++; trustedFor.current = null; rowsSaved.current = ''; setCloudRows(null); overrule.current = false; setStale(null) }
  const askCloud = (s: RecordState, rows: boolean): Promise<CloudAnswer> => askTheCloud(s, rows, { seen: () => seenAt(s.game.id), rows: knownRows(s.game.id) })
  // the numbers other games of the day turned out to have (this device's own list of games may be an old one)
  const numbersTaken = useRef(new Set<string>())
  /** this game gets the day's next free number, here and in the steps 復原 goes back to */
  const giveNumber = (s: RecordState, there?: Game): RecordState => {
    numbersTaken.current.add(s.game.id)
    const id = nextGameId(s.game.date, [...useDataStore.getState().base.games.map((g) => g.id), ...numbersHere(), ...(cloudDrafts ?? []).map((d) => d.game_id), ...numbersTaken.current])
    const next = renumbered(s, id), picked = readFinish(s.game.id, draftKey)
    if (picked) keepFinish({ ...picked, id }, draftKey)
    latest.current = next
    forgetCloud()
    setState((x) => (x ? renumbered(x, id) : x)); setHistory((h) => h.map((x) => renumbered(x, id)))
    setMsg(numberNote(s.game.id, there?.opponent, id))
    return next
  }
  const savedNow = (at: string | null) => { setSaveFailed(null); setSynced(at); setMsg((m) => (m?.startsWith(SAVE_FAILED) ? null : m)) }
  /** what the last `takeIn` could not take in: 結束比賽 says it with its result */
  const missed = useRef<string[]>([])
  /** another device's changes since this device's last save, taken into the progress as it stands now — a tap made while
   *  the cloud was being read is in it — and into the steps 復原 goes back to */
  const takeIn = (s1: RecordState, now: CloudGame | null): RecordState => {
    missed.current = []
    const mine = knownRows(s1.game.id), was = mine && cameFrom(now, mine.known, mine.lost)
    if (!was || !now) return s1
    const cur = latest.current?.game.id === s1.game.id ? latest.current : s1
    const m = mergeOutsideEdits(cur, was, now)
    const notes = [
      ...(m.changed ? [`已收進「修改資料」的修改（${m.changed} 處）${m.skipped ? '；改到打擊結果或跑者的部分沒有收進來，請在「逐打席」確認' : ''}。`] : []),
      ...(m.moved ? ['有人在「修改資料」加了、刪了或移動了打席，比賽中沒辦法收進來，先照這台的紀錄；請等比賽結束再改一次。'] : []),
    ]
    if (notes.length) setMsg(notes.join(''))
    missed.current = leftOut(m)
    if (!m.changed) return s1
    latest.current = m.state
    setState((x) => (!x || x === cur ? x && m.state : mergeOutsideEdits(x, was, now).state))
    setHistory((h) => h.map((x) => mergeOutsideEdits(x, was, now).state))
    return m.state
  }
  // 結束比賽 is being saved: nothing else writes the game meanwhile (the automatic retry put the unfinished one back over it)
  const closing = useRef(false)
  /** true once the latest state is in the cloud */
  const sync = (force = false): Promise<boolean> => {
    if (practice || latest.current?.practice) return Promise.resolve(true)   // a practice never leaves this device
    if (closing.current) return Promise.resolve(false)
    if (force) rowsSaved.current = ''
    if (syncing.current) { again.current = true; return syncing.current }
    const run = (async () => {
      await Promise.resolve()   // let syncing.current be set before anything below can finish
      try {
        do {
          again.current = false
          if (followTab()) return false
          const s = latest.current
          if (!s) break
          if (s === borrowed.current) return false
          const id = s.game.id, turn = round.current
          /** finished, given up or replaced while the cloud was being asked, here or in another tab: nothing of it is
           *  written any more */
          const gone = () => followTab() || round.current !== turn || latest.current?.game.id !== id
          const first = trustedFor.current !== id
          const { status, error } = useDataStore.getState().cloud
          if (first && !overrule.current && status !== 'ready') {
            // the cloud's games are still loading: the save goes once they are in. They did not come: they are asked for
            // again (below, with every other save that did not go through)
            if (status === 'error') setSaveFailed(errorText(error ?? NO_NETWORK))
            return false
          }
          if (first) cloudRows.current = keptBase(id) ?? cloudRows.current   // (another tab may have saved since)
          let s1 = s
          let edit = toGameEdit(s1)
          let key = JSON.stringify(edit)
          const rows = (s1.batting.length > 0 || s1.pitching.length > 0) && key !== rowsSaved.current
          const found = !overrule.current && (rows || first || !seenAt(id)) ? await askCloud(s1, rows || first) : null
          if (closing.current) return false
          if (gone()) { again.current = !!latest.current; continue }
          if (found?.another) { giveNumber(s1, found.now?.game); again.current = true; continue }
          if (found?.stale) { setStale(found.stale); return false }
          trustedFor.current = id
          // the cloud has this very progress already (opened again, or 接續 on another device only to look): nothing to write
          if (first && !force && !knownRows(id)?.lost && found?.head && s1.updatedAt && found.head.stateAt === s1.updatedAt) {
            setSeen(id, found.head.at)
            // (what the cloud held when that progress was written: a fix made in 修改資料 since is told from it)
            if (!knownRows(id) && found.now) setCloudRows(id, asWritten(rowsOf(edit), found.now))
            const merged = takeIn(s1, found.now)
            rowsSaved.current = merged === s1 ? key : ''   // (a plate appearance sent just now may be in it)
            if (merged !== s1 && found.now) setCloudRows(id, found.now)
            savedNow(s1.updatedAt)
            continue
          }
          if (rows) {
            if (found) {
              const merged = takeIn(s1, found.now)
              if (merged !== s1) { s1 = merged; edit = toGameEdit(s1); key = JSON.stringify(edit) }
            }
            // (until the answer is here the cloud holds the one or the other)
            const out = rowsOf(edit)
            setCloudRows(id, found?.now ?? knownRows(id)?.known, out); rowsSaved.current = ''
            await saveGame(edit)
            if (closing.current) return false   // (結束比賽 waited long enough: from here on its rows are the ones to know)
            const after = gone() ? null : await fetchCloudGame(id).catch(() => null)
            if (closing.current) return false
            // (as it was sent, in the fields the cloud keeps: a fix saved there just before it was read back still stands out)
            if (!gone()) { rowsSaved.current = key; setCloudRows(id, after && asWritten(out, after), after ? null : out) }
          }
          if (gone()) { again.current = !!latest.current; continue }
          const at = new Date().toISOString(), body = { ...s1, device: deviceTag() }
          let ok = await saveCloudDraft(id, body, cloud.user?.email, { at, seen: overrule.current ? null : seenAt(id) })
          if (ok === 'moved') {
            // the copy this device wrote last is not there: another device's now — or its own, whose answer got lost
            const { stale: taken } = await askCloud(s1, false)
            if (taken) { setStale(taken); return false }
            if (closing.current) return false
            if (gone()) { again.current = !!latest.current; continue }
            ok = await saveCloudDraft(id, body, cloud.user?.email, { at })
          }
          if (ok === false) setDraftsSupported(false)
          else if (gone()) { again.current = !!latest.current; continue }
          else setSeen(id, at)
          overrule.current = false
          savedNow(s1.updatedAt ?? null)
          setAutoSaved(new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
        } while (again.current)
        return true
      } catch (e) {
        if (!latest.current) return false   // (the game is finished or given up: nothing is left to save)
        setSaveFailed(errorText(e))
        if (!isOffline(e)) setMsg(`${SAVE_FAILED}：${errorText(e)}`)   // (no network: the status line says it, and it goes again by itself)
        return false
      }
      finally { syncing.current = null }
    })()
    syncing.current = run
    return run
  }
  const cloudSync = !practice && !!state && cloud.configured && !!cloud.user && cloud.isEditor
  const lentNow = !!state && state === lent
  useEffect(() => {
    if (!cloudSync || lentNow) return
    const t = window.setTimeout(() => void sync(), 1000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // cloud.status: a progress that waited for the cloud's games to load syncs as soon as they are in
  }, [state?.updatedAt, state?.game.id, cloudSync, cloud.status, lentNow])
  // a save that did not go through (no signal at the field) goes again by itself: when the connection is back, when the
  // page is looked at again, and every 15 seconds — it used to wait for the next tap, or for 重試儲存
  const waiting = !!saveFailed && cloudSync && !stale
  useEffect(() => {
    if (!waiting) return
    const go = () => {
      if (document.visibilityState !== 'visible') return   // (also where the browser says there is no network: it can be wrong)
      const store = useDataStore.getState()
      // (the site's games never came — the first load failed: they are read first, and the save follows once they are in)
      if (store.cloud.status === 'error' && trustedFor.current !== latest.current?.game.id) void store.loadCloud()
      else void sync()
    }
    const t = window.setInterval(go, 15_000)
    window.addEventListener('online', go); document.addEventListener('visibilitychange', go)
    return () => { window.clearInterval(t); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', go) }
  }, [waiting]) // eslint-disable-line react-hooks/exhaustive-deps
  useKeepAwake(!!state && !stale)

  // (the first pitch and every plate appearance are timed for 比賽時間; undo goes back to the state without the stamp)
  const apply = (fn: (s: RecordState) => RecordState) => setState((s) => { if (!s) return s; setHistory((h) => [...h.slice(-59), s]); const now = new Date().toISOString(); const next = fn(s); return { ...stampTimes(s, next, now), updatedAt: now } })
  // cloud drafts: what other devices left in progress
  const [cloudDrafts, setCloudDrafts] = useState<CloudDraft<RecordState>[] | null>(null)
  const [draftsSupported, setDraftsSupported] = useState(true)
  const refreshDrafts = async () => {
    if (practice || !cloud.configured || !cloud.user) return
    try { const d = await listCloudDrafts<RecordState>(); if (d === null) setDraftsSupported(false); else setCloudDrafts(d) } catch { /* offline: ignore */ }
  }
  // (a game that waits on this device is not among them — the recorder is asked about it where it waits —, nor one that went
  // from here; read again once its progress is out of the cloud)
  const { games: onList, left } = useWaiting()
  const inProgress = state ? [] : (cloudDrafts ?? []).filter((d) => !onList.some((w) => w.state.game.id === d.game_id) && !(d.game_id in progressLeft()))
  useEffect(() => { void refreshDrafts() /* eslint-disable-line react-hooks/exhaustive-deps */ }, [cloud.user, onList.length, left])
  /** the progress on this device, which another tab of it has gone on with (the device keeps one game at a time) */
  const adopt = (here: RecordState) => {
    const id = here.game.id, rows = keptBase(id)
    if (latest.current?.startedAt !== here.startedAt) setFinish(null)
    rereadSeen(); forgetCloud()
    if (rows) setCloudRows(id, rows.known, rows.lost)
    latest.current = here; setState(here); setHistory([]); setSheet((n) => n + 1)
  }
  /** A game another tab is recording is not written over by one opened here: this page goes on with that one, and says so. */
  const inTheWay = (then: string): boolean => {
    if (latest.current || !followTab()) return false
    const { game } = latest.current!
    setMsg(`這台裝置正在記 ${md(game.date)} vs ${game.opponent}：先結束這場，再${then}。`)
    return true
  }
  // (back on this page: another tab may have gone on meanwhile — or beside it, in a window next to this one —, and so may
  // another device)
  useEffect(() => {
    const here = () => { if (document.visibilityState === 'visible') { followTab(); lend(null) } }
    const back = () => { here(); if (document.visibilityState === 'visible') void refreshDrafts() }
    const onStorage = (e: StorageEvent) => { if (document.visibilityState === 'visible' && (e.key === null || e.key === draftKey)) followTab() }
    document.addEventListener('visibilitychange', back); window.addEventListener('focus', here); window.addEventListener('storage', onStorage)
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', here); window.removeEventListener('storage', onStorage) }
  }, [cloud.user]) // eslint-disable-line react-hooks/exhaustive-deps
  const newerCloud = !practice && state && cloudDrafts ? cloudDrafts.find((d) => d.game_id === state.game.id && d.state.device !== deviceTag() && (!state.updatedAt || d.updated_at > state.updatedAt) && d.state.updatedAt !== state.updatedAt) ?? null : null
  const resume = (d: CloudDraft<RecordState>) => {
    if (inTheWay('接續另一場')) return
    forgetCloud(); setSeen(d.game_id, d.updated_at)
    setState(d.state); setHistory([]); setSheet((n) => n + 1); setMsg(`已載入 ${d.game_id} 的進度（${new Date(d.updated_at).toLocaleString('zh-TW')}）`)
  }
  /** 接續另一台的紀錄: the cloud's copy as it is now, not as it was when this page last looked */
  const takeOver = async (id: string) => {
    try {
      const d = (await listCloudDrafts<RecordState>())?.find((x) => x.game_id === id)
      if (d) resume(d); else setMsg('雲端已經沒有這場進行中的紀錄')
    } catch (e) { setMsg(`讀不到雲端的進度：${errorText(e)}`) }
  }
  const playedHere = (id: string) => { const b = useDataStore.getState().base; return b.batting.some((p) => p.gameId === id) || b.pitching.some((p) => p.gameId === id) }
  /** this device's progress of the game, gone (the cloud's is left as it is) */
  const dropHere = () => { if (followTab()) return; clearDraft(); setSeen(null); forgetCloud(); setState(null); setHistory([]); void refreshDrafts() }
  const undo = () => setHistory((h) => { const prev = h[h.length - 1]; if (prev) setState(prev); return h.slice(0, -1) })
  // (隊內賽: the other side's pitchers too — the 勝投 may be theirs, and so may a 救援 or 中繼)
  const theirPitchers = useMemo(() => (state?.intra ? [...new Set([state.intra.startingPitcher, ...state.batting.map((p) => p.oppPitcher ?? ''), state.oppPitcher?.name ?? ''])].filter(Boolean) : []), [state])
  const usedPitchers = useMemo(() => (state ? [...new Set([state.pitcher, ...state.pitching.map((p) => p.pitcher), ...theirPitchers])].filter(Boolean) : []), [state, theirPitchers])
  const relievers = useMemo(() => (state ? [...reliefPitchers(state), ...theirPitchers.slice(1)] : []), [state, theirPitchers])
  // 中繼 the score suggests (MLB's hold: came in with a save situation, got an out, left still ahead); never picked for him
  const reliefs = useMemo(() => (state ? reliefEntries(state.pitching, { homeAway: state.game.homeAway, ourLine: runsByInning(state.batting) }) : []), [state])
  const openFinish = () => {
    setFinishError(null)
    if (!state) return
    // (what was picked before, when no plate appearance was played since — or, for a game that was finished with it, when
    // the same side is ahead; its times too when nothing at all was changed, or when it was finished with them: a batter
    // forgotten there and added at home did not make it end at home — but half an inning more did)
    const { n } = finishAt(state), kept = readFinish(state.game.id, draftKey), was = kept && (kept.n === n || kept.lead === ahead(state)) ? kept : null
    const timed = was && (was.at === (state.updatedAt ?? '') || (was.lead !== undefined && n - was.n < 3))
    setFinish({ w: '', l: '', sv: '', holds: [], ...was?.form, ...(timed ? {} : finishTimes(state)) } as FinishForm)
  }
  // one pitcher gets only one of 勝投／中繼／救援: picking him as 勝投 or 救援 takes him off 中繼
  const pickDecision = (k: 'w' | 'l' | 'sv', v: string) => setFinish((f) => (f ? { ...f, [k]: v, holds: k === 'l' ? f.holds : f.holds.filter((h) => h !== v) } : f))
  // a decided game whose 勝投 (or 敗投) is one of the pitchers listed here and still empty: said in the sheet, never in the way
  const missingDecision = (() => {
    if (!finish || !state) return ''
    const { us, opp } = score(state), won = state.intra ? us !== opp : us > opp, lost = state.intra ? us !== opp : us < opp
    const names = [...(won && !finish.w ? ['勝投'] : []), ...(lost && !finish.l ? ['敗投'] : [])]
    return names.length ? `${names.join('、')}還沒選` : ''
  })()
  const canEdit = !cloud.configured || (!!cloud.user && cloud.isEditor)
  // still finding out who is signed in
  const checking = cloud.configured && (!cloud.authReady || (!!cloud.user && cloud.role === undefined))
  useEffect(() => { if (canEdit) setSignIn(false) }, [canEdit])

  // (a game in progress on this device stays open, whoever is signed in: a sign-in that ended in the middle of it used to
  // close the page. Nothing of it reaches the cloud until a 紀錄員 is signed in again)
  if (!canEdit && !practice && !state) {
    if (checking) return <PageLoading />
    return (
      <>
        <PageHeader title="紀錄比賽" description="紀錄員登入後就能在這裡逐球紀錄，不必再用 Excel 匯入。" />
        <WaitingGames onOpen={null} />
        <div className="max-w-md flex flex-col gap-4">
          <CloudPanel />
          {!ARCHIVE && (
            <Card still bodyClassName="p-4 flex flex-col gap-3">
              <p className="text-[13px] text-ink-2 leading-relaxed">還沒有紀錄員帳號？可以先用練習模式熟悉按鈕（不用登入、不會存檔）</p>
              <Button variant="outline" size="sm" icon={<PenLine />} to="/record?practice=1" className="self-start">開始練習</Button>
            </Card>
          )}
        </div>
      </>
    )
  }
  const saveDraft = async (): Promise<boolean> => {
    if (!state || practice) return false
    setMsg(null)
    if (cloud.configured) {
      // the autosave, now and in full (another device then gets the latest substitutions too)
      const ok = await sync(true)
      if (ok) setMsg('已儲存，全隊現在就看得到這場的進度')
      return ok
    }
    try {
      const w = await saveGame(toGameEdit(state))
      setMsg(w.length ? `已儲存（${w.length} 則提醒，結束比賽時會列出）` : '已儲存')
      return true
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); return false }
  }
  /** the game's progress out of the cloud, also after a save still on its way (record/sendWaiting) */
  const clearCloud = (id: string) => {
    const seen = seenAt(id)
    if (seen) setSeen(null)
    return clearProgress(id, seen, syncing.current)
  }
  const abandon = () => {
    if (!state || practice || followTab()) return
    const id = state.game.id
    // (what is on this device alone is gone for good)
    const onlyHere = cloud.configured && state.updatedAt !== synced
    const ask = !onlyHere ? '放棄這場未完成的紀錄？（已儲存到雲端的打席不受影響，只會清掉接續用的進度）'
      : knownRows(id) || seenAt(id) ? '這場最後記的還沒上傳，放棄就沒有了。確定放棄？'
        : '這場還沒上傳，放棄就沒有了。確定放棄？'
    if (!window.confirm(ask)) return
    clearDraft(); forgetCloud(); setState(null); setHistory([])
    // after a save still on its way, so it cannot put the progress back (then the game is no longer 比賽進行中)
    if (cloud.configured) { forgetLiveGame(id); void clearCloud(id).then(() => { void refreshDrafts(); void liveGameEnded(id) }) }
    else void liveGameEnded(id)
  }
  // with the cloud every play is saved by itself: a status line, and a button only to retry a failed save
  const pending = !!state && !lentNow && state.updatedAt !== synced
  // (without a network that is said at once: the first save can take half a minute to find out, with the sign-in run out)
  const failed = saveFailed ?? (pending && noNet ? NO_NETWORK : null)
  const save: SaveState = practice ? { tone: 'ok', status: '練習中：不會存檔', button: null, saving: false, onSave: () => undefined }
    : cloud.configured && !canEdit && !checking
    ? { tone: 'failed', unsaved: '還沒登入', status: '還沒用紀錄員登入：紀錄只存在這台裝置，登入後會自動同步', button: '登入', saving: false, onSave: () => setSignIn(true) }
    : lentNow ? { tone: 'ok', status: '這場正在另一個分頁紀錄', button: null, saving: false, onSave: () => undefined }
    : cloud.configured
    ? failed ? { tone: localOk && failed === NO_NETWORK ? 'pending' : 'failed', unsaved: failed === NO_NETWORK ? '沒有網路' : '還沒同步', status: !localOk ? '同步失敗，這台裝置也存不下：先別關掉這頁' : failed === NO_NETWORK ? '沒有網路：紀錄存在這台裝置，連上後會自動同步' : '同步失敗：最新進度只在這台裝置', button: '重試儲存', saving: cloud.pushing, onSave: () => void saveDraft() }
      : { tone: pending ? 'pending' : 'ok', status: pending ? '還沒同步…' : autoSaved ? `已同步到雲端 ${autoSaved}` : '每次點選都會自動同步到雲端', button: null, saving: cloud.pushing, onSave: () => void saveDraft() }
    : localOk ? { tone: 'ok', status: '進度存在這台裝置；關掉再打開這頁可以接續', button: '儲存', saving: cloud.pushing, onSave: () => void saveDraft() }
      : { tone: 'failed', status: '這台裝置的儲存空間已滿，進度沒有存起來：先別關掉這頁', button: '儲存', saving: cloud.pushing, onSave: () => void saveDraft() }
  // (without a database there is nothing to wait for)
  const aside = cloud.configured && !practice
  const complete = async () => {
    if (!state || !finish || followTab()) return
    setMsg(null)
    if (practice || state.practice) {
      // nothing is saved: back to the practice setup with what was recorded
      const sc = score(state)
      const pas = state.batting.filter(isPA).length + state.pitching.filter(isPA).length
      clearDraft(); setState(null); setHistory([]); setFinish(null)
      setMsg(`練習結束，沒有存檔：${TEAM_NAME} ${sc.us}：${sc.opp} ${state.game.opponent}，共記了 ${pas} 個打席。`)
      document.scrollingElement?.scrollTo?.({ top: 0 })
      return
    }
    setFinishing(true); setFinishError(null); closing.current = true
    // (put aside meanwhile, 先存在這台: from there on the game goes by itself, and this try does nothing more)
    const mine = asides.current, left = () => asides.current !== mine
    try {
      let last = latest.current ?? state, now: CloudGame | null = null
      if (cloud.configured && !overrule.current) {
        // a save still on its way first: it may be taking in another device's fix (a request that gets no answer does
        // not hold the finish up)
        await Promise.race([syncing.current, new Promise((r) => window.setTimeout(r, 8000))])
        if (left()) return
        last = latest.current ?? state
        // another device may have gone on with the game, or fixed something in 修改資料 since the last save
        if (!knownRows(last.game.id)) cloudRows.current = keptBase(last.game.id)
        let asked = await askCloud(last, true)
        while (asked.another && !left()) { last = giveNumber(last, asked.now?.game); asked = await askCloud(last, true) }
        if (left()) return
        if (asked.stale) { setFinish(null); setStale(asked.stale); return }
        last = takeIn(last, asked.now)
        now = asked.now
      }
      const edit = finishedEdit(last, finish)
      const id = last.game.id
      // (its answer may get lost: the next check then knows these rows, a 未完成打席 and 殘壘 among them, as its own)
      if (cloud.configured) { setCloudRows(id, now ?? knownRows(id)?.known, rowsOf(edit)); rowsSaved.current = '' }
      const w = await saveGame(edit)
      if (left()) return
      latest.current = null   // (nothing of it is written from here on)
      if (cloud.configured && !last.suspended) void sendPush(endMessage(last))
      if (cloud.configured) void clearCloud(id).then(() => liveGameEnded(id))
      clearDraft(); forgetCloud(); setState(null); setHistory([]); setFinish(null)
      // the game page shows its result at once (the shared list of games in progress is read again)
      forgetLiveGame(id); if (!cloud.configured) void liveGameEnded(id)
      navigate(`/games?game=${encodeURIComponent(id)}`)
      const news = [...missed.current, ...newsOf(w)]
      if (news.length) window.alert(`已儲存。請核對：\n${news.map((x) => `・${x}`).join('\n')}`)
    } catch (e) {
      if (left()) return
      // (in the sheet: a line on the page behind it went unseen)
      setFinishError(isOffline(e) ? `沒有網路，還沒存到雲端。${KEEP_HERE}` : `沒有存成功：${errorText(e)}`)
      if (cloud.configured) setSaveFailed(errorText(e))   // (the progress still goes by itself once it can)
    } finally { if (!left()) { closing.current = false; setFinishing(false) } }
  }
  /** 先存在這台: the finished game waits on this device and goes by itself once there is a network (record/waitingList); the
   *  page is free for the next one */
  const putAside = () => {
    if (followTab()) return
    const last = latest.current   // (null once it is aside: a second tap on the button changes nothing)
    if (!last || !finish || practice) return
    const id = last.game.id
    const w: WaitingGame = { at: new Date().toISOString(), state: last, finish, seen: seenAt(id), rows: knownRows(id) ?? keptBase(id), ...(overrule.current ? { overrule: true } : {}) }
    if (!putWaiting(w)) { dropCloudCache(); if (!putWaiting(w)) { setFinishError('這台裝置的空間滿了，存不下：先別關掉這頁，有網路後按「再試一次」。'); return } }
    asides.current++
    waitFor(syncing.current)
    latest.current = null; closing.current = false
    clearDraft(); forgetCloud(); setSeen(null); setState(null); setHistory([]); setFinish(null); setFinishing(false); setSaveFailed(null); setMsg(null)
    forgetLiveGame(id)
    document.scrollingElement?.scrollTo?.({ top: 0 })
  }
  /** and back into the page: to go on with it, to put something right, or to answer whose the game is */
  const openWaiting = ({ at }: WaitingGame) => {
    if (inTheWay('打開另一場')) return
    const w = findWaiting(at)   // (as it is now: it may have gone meanwhile)
    if (!w) return
    const id = w.state.game.id
    dropWaiting(w.at)
    forgetCloud(); setSeen(w.seen ? id : null, w.seen ?? '')
    if (w.rows) setCloudRows(id, w.rows.known, w.rows.lost)
    overrule.current = !!w.overrule
    keepFinish({ ...finishAt(w.state), form: w.finish, lead: ahead(w.state) }, draftKey)
    latest.current = w.state; setState(w.state); setHistory([]); setMsg(null)
    document.scrollingElement?.scrollTo?.({ top: 0 })
  }

  return (
    <>
      {/* during a game the scoreboard bar is the top of the page (the top bar already says 紀錄比賽) */}
      {state ? <h1 className="sr-only">{practice ? '練習紀錄' : '紀錄比賽'}：{state.game.date} vs {state.game.opponent}</h1>
        : practice ? <PageHeader title="練習紀錄" description="和正式紀錄一樣的畫面，但不會存檔：記錯也沒關係。"
            actions={<><Button variant="ghost" size="sm" to="/guide/cheatsheet">紀錄員小抄</Button><Button variant="ghost" size="sm" to="/record">回到正式紀錄</Button></>} />
        : <PageHeader title="紀錄比賽" description="填好比賽資訊與先發，就能逐球紀錄；每個打席會自動寫成和總表一樣的格式。"
            actions={!ARCHIVE && <><Button variant="ghost" size="sm" icon={<PenLine />} to="/record?practice=1" title="和正式紀錄一樣的畫面，但不會存檔">練習紀錄</Button><Button variant="ghost" size="sm" icon={<BedDouble />} to="/pitching/rest">投手休息表</Button></>} />}
      {practice && !state && realDraft && <div className="text-[13px] text-ink-2">這台裝置還有一場正式比賽的進度（{md(realDraft.game.date)} vs {realDraft.game.opponent}），練習不會動到它。</div>}
      {msg && <div role="status" className="rounded-[var(--radius-sm)] border border-border bg-surface-2 px-3 py-2.5 text-[13px] text-ink">{msg}</div>}
      {!state && !practice && <OfflineReady />}
      {!state && !practice && <WaitingGames onOpen={openWaiting} onAgain={() => void sendWaiting(true)} />}
      {inProgress.length > 0 && (
        <Card title="雲端有進行中的比賽" subtitle="在另一台裝置開始的紀錄，可以在這裡接續" flush>
          <ul className="divide-y divide-[var(--border)]">
            {inProgress.map((d) => (
              <li key={d.game_id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-ink truncate">{d.state.game.date}・vs {d.state.game.opponent}<span className="text-muted font-normal ml-2 tnum">{d.game_id}</span></div>
                  <div className="text-[12px] text-muted tnum">第 {d.state.inning} {d.state.half === 'top' ? '上' : '下'}・{score(d.state).us} : {score(d.state).opp}・最後更新 {new Date(d.updated_at).toLocaleString('zh-TW')}{d.updated_by ? `・${d.updated_by}` : ''}</div>
                </div>
                <Button size="sm" variant="primary" icon={<CloudDownload />} onClick={() => resume(d)}>接續</Button>
                <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`刪除 ${d.game_id} 的進度？（已儲存的打席不受影響）`)) void deleteCloudDraft(d.game_id).then(refreshDrafts) }}>刪除進度</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {state && newerCloud && stale?.gameId !== state.game.id && (
        <div role="status" className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-border bg-surface-2 px-3 py-2.5 text-[13px] text-ink">
          <CloudDownload className="size-4 text-muted shrink-0" />
          <span className="min-w-0 flex-1">雲端有這場比賽較新的進度（{new Date(newerCloud.updated_at).toLocaleString('zh-TW')}{newerCloud.updated_by ? `・${newerCloud.updated_by}` : ''}），可能是另一台裝置繼續記的。</span>
          <Button size="sm" onClick={() => { if (!pending || window.confirm('這台最後記的可能還沒上傳，載入之後就沒有了。確定載入？')) resume(newerCloud) }}>載入較新進度</Button>
        </div>
      )}
      {!practice && cloud.configured && !draftsSupported && state && <div className="text-[12px] text-muted">要在別的裝置接續這場，請管理員在 Supabase 執行一次 supabase/migrations/2026-09-10_record_drafts.sql。</div>}
      {!practice && cloud.configured && !dayRosterSupported && state && <div className="text-[12px] text-muted">{DAY_ROSTER_UNSUPPORTED}（比分與打席照常儲存）</div>}
      {cloud.configured && !oppHandOn && state && <div className="text-[12px] text-muted">對方投手（左投／右投）要等管理員在 Supabase 執行 {RECORD_FIELDS_MIGRATION} 才會記（比分與打席照常儲存）</div>}
      {cloud.configured && !practice && !oppBatsOn && state && <div className="text-[12px] text-muted">對方打者左打／右打要等管理員在 Supabase 執行 {OPP_BATS_MIGRATION} 才會記（其他紀錄照常儲存）</div>}
      {state && stale && stale.gameId === state.game.id ? (
        <StaleCard stale={stale} state={state} played={stale.cloudPAs > 0 || playedHere(state.game.id)} onTakeOver={() => void takeOver(state.game.id)} onDrop={dropHere}
          onApart={() => { giveNumber(state); void sync() }}
          onReplace={() => { trustedFor.current = state.game.id; overrule.current = true; setStale(null); void sync(true) }} />
      ) : !state ? <Setup practice={practice} taken={(cloudDrafts ?? []).map((d) => d.game_id)} onStart={(s) => {
        if (inTheWay('開始新的一場')) return false
        if (!practice) { forgetCloud(); setSeen(null); clearSent() }
        setState(s); setHistory([]); setMsg(null); document.scrollingElement?.scrollTo?.({ top: 0 })
        return true
      }} /> : (
        <>
          {focus ? createPortal(
            // (over the top bar and the tabs, under the sheets at 50: 換投 and the runners opened behind it)
            <div className="fixed inset-0 z-[45] bg-bg text-ink overflow-y-auto" role="region" aria-label="全螢幕紀錄">
              <div className="max-w-[var(--content-max)] mx-auto px-3 py-3 md:px-6 md:py-5 flex flex-col gap-4">
                {/* (two lines on a narrow phone: the game, then the sync state — neither cut short) */}
                <div className="flex items-center gap-x-3 gap-y-0.5 flex-wrap text-[12px] text-muted">{practice && <PracticeTag />}<span className="font-medium text-ink">{state.game.date}・vs {state.game.opponent}</span><span className={cx(save.tone === 'failed' && 'text-critical-text font-medium', save.tone === 'pending' && 'text-warning-text')}>{save.status}</span><button type="button" onClick={toggleFocus} className="ml-auto inline-flex items-center gap-1 text-ink-2 hover:text-ink cursor-pointer"><Minimize2 className="size-3.5" />離開全螢幕</button></div>
                <Live key={sheet} state={state} apply={apply} undo={undo} canUndo={history.length > 0} save={save} onAbandon={abandon} onFinish={openFinish} focus onToggleFocus={toggleFocus} large={large} onToggleLarge={toggleLarge} oppHandOn={oppHandOn} oppBatsOn={oppBatsOn} practice={practice} />
              </div>
            </div>, document.body)
            : <Live key={sheet} state={state} apply={apply} undo={undo} canUndo={history.length > 0} save={save} onAbandon={abandon} onFinish={openFinish} focus={false} onToggleFocus={toggleFocus} large={large} onToggleLarge={toggleLarge} oppHandOn={oppHandOn} oppBatsOn={oppBatsOn} practice={practice} />}
        </>
      )}
      <Sheet open={!!finish && !!state} onClose={() => { if (!finishing) setFinish(null) }} ariaLabel={practice ? '結束練習' : '結束比賽'} side="bottom" desktopFrom="sm" panelClassName="sm:max-w-md" contentClassName="record-zoom">
        {finish && state && (
          <div className="p-5 flex flex-col gap-4">
            <div><div className="text-[16px] font-semibold text-ink">{practice ? '結束練習' : '結束比賽'}</div><div className="text-[13px] text-ink-2 mt-1 tnum">{TEAM_NAME} {score(state).us} : {score(state).opp} {state.game.opponent}・{state.inning} 局{state.runners.length ? '・壘上跑者會記為殘壘' : ''}</div></div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-2">比賽時間</span>
              {/* (two columns on phones: a time input with 下午 needs the width; the total goes under them) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
                <Field label="開賽"><Input type="time" value={finish.start} onChange={(e) => setFinish({ ...finish, start: e.target.value })} className="tnum" /></Field>
                <Field label="結束"><Input type="time" value={finish.end} onChange={(e) => setFinish({ ...finish, end: e.target.value })} className="tnum" /></Field>
                {(() => {
                  const d = durationMinutes(finish.start, finish.end)
                  return <span className={cx('col-span-2 sm:col-span-1 sm:h-10 sm:pointer-fine:h-9 flex items-center text-[13px] tnum', isLongGame(d) ? 'text-warning-text' : 'text-ink')}>{d ? (isLongGame(d) ? LONG_GAME_NOTE : `共 ${formatDuration(d)}`) : ''}</span>
                })()}
              </div>
              <p className="text-[12px] text-muted">{finish.live ? '依第一球和最後一個打席的時間自動帶入；看影片補記的話請改成實際時間' : '這場不是現場即時紀錄，時間可以自己填或留空'}</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="勝投"><PlayerSelect value={finish.w} onChange={(v) => pickDecision('w', v)} names={usedPitchers} placeholder="—" className="w-full" /></Field>
              <Field label="敗投"><PlayerSelect value={finish.l} onChange={(v) => pickDecision('l', v)} names={usedPitchers} placeholder="—" className="w-full" /></Field>
              <Field label="救援"><PlayerSelect value={finish.sv} onChange={(v) => pickDecision('sv', v)} names={usedPitchers} placeholder="—" className="w-full" /></Field>
            </div>
            {/* (15 games of one season went out without a 勝投 because nothing said the field was still empty: saving stays allowed) */}
            {!practice && missingDecision && <p role="status" className="-mt-2 text-[12px] text-warning-text">{missingDecision}</p>}
            {relievers.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-ink-2">中繼（可複選，選填）</span>
                <HoldPicker names={relievers} value={finish.holds} onChange={(holds) => setFinish({ ...finish, holds })} disabled={[finish.w, finish.sv]} suggested={holdCandidates(reliefs, [finish.w, finish.sv])} />
                <span className="text-[12px] text-muted">建議：救援情境上場、拿到至少 1 個出局、退場時仍領先（勝投、救援不算）。勝投、中繼、救援只能擇一</span>
              </div>
            )}
            <p className="text-[12px] text-muted">{practice ? '練習不會存檔：結束後回到練習設定頁。' : '儲存後會跳到這場比賽的頁面；之後仍可用「修改資料」調整。'}</p>
            {finishError ? <p role="alert" className="text-[13px] font-medium text-critical-text">{finishError}</p>
              : aside && slow && <p role="status" className="text-[13px] text-warning-text">{navigator.onLine === false ? '沒有網路。' : '網路很慢，還在試。'}{KEEP_HERE}</p>}
            <div className="flex justify-end gap-2 flex-wrap"><Button variant="outline" onClick={() => setFinish(null)} disabled={finishing}>再想想</Button>{aside && (finishError || slow) && <Button variant="primary" onClick={putAside}>先存在這台</Button>}<Button variant={aside && (finishError || slow) ? 'outline' : 'primary'} onClick={() => void complete()} disabled={finishing}>{practice ? '結束（不存檔）' : finishing ? '儲存中…' : finishError ? '再試一次' : '儲存並結束'}</Button></div>
          </div>
        )}
      </Sheet>
      <AuthDialog open={signIn && !canEdit} onClose={() => setSignIn(false)} />
    </>
  )
}

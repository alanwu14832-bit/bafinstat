import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Camera, CheckCircle2, Info, Maximize2, Pencil, Printer, Share2, Smartphone, Trash2, Video, X } from 'lucide-react'
import { TeamLogo } from '../components/ui/TeamLogo'
import { OppMark } from '../components/ui/GameCard'
import { Sheet } from '../components/ui/Sheet'
import { findNavItem } from '../components/layout/nav'
import { useAccess } from '../hooks/useAccess'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { LineScoreBoard, PlateBadge } from '../components/ui/Scoreboard'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Tabs } from '../components/ui/Tabs'
import { BattingPlayByPlay, PitchLegend, PitchingPlayByPlay } from '../components/ui/PlayByPlay'
import { Button } from '../components/ui/Button'
import { DataTable, type Column } from '../components/ui/DataTable'
import { GameEditor, StoryDialog } from '../components/ui/lazy'
import type { EditorView } from '../components/ui/GameEditor'
import { writeEditDraft } from '../components/ui/editDraft'
import { rosterNames } from '../components/ui/PlayerSelect'
import { RosterSortToggle, useRosterSort } from '../components/ui/RosterSortToggle'
import { sortNames } from '../data/rosterSort'
import { useDataStore } from '../store/data'
import { extractGame, reconcileFielding, type GameEdit } from '../data/edit'
import { mergeNewer, newerText, type NewerMerge } from '../data/editMerge'
import { fetchCloudEdit } from '../data/supabase'
import { errorText } from '../lib/errorText'
import { applyStealRepairs, stealRepairs } from '../data/stealRepair'
import { applyEarnedRepairs, EARNED_BY_HAND_NOTE, earnedRepairs } from '../record/earned'
import { auditGame } from '../data/audit'
import { gameAppearances, hasRosterNames, SUB_KIND_LABEL, type AppearanceRow, type GameAppearances } from '../data/gameRoster'
import { gameRecap } from '../data/recap'
import { FindingTiles } from '../components/ui/FindingTiles'
import { gameTimeText } from '../data/gameTime'
import { useStats } from '../hooks/useStats'
import { boardLine, resultText, shownLine, withLiveResult, type BattingLine, type GameSummary, type PitchingLine } from '../data/stats'
import { PendingBadge, resultBadge } from '../components/ui/ResultBadge'
import { mayBeLive } from '../data/liveGames'
import { useLiveGames } from '../hooks/useLiveGames'
import { f2, f3, pct, signedPts } from '../lib/fmt'
import { WinProbChart } from '../components/charts/lazy'
import { KeyPlays } from '../components/ui/KeyPlays'
import { WinModelNote, winRulesText } from '../components/ui/WinModelNote'
import { useWinData } from '../hooks/useWinData'
import { keyPlays, keyRowSets, rowWins, withWinBatting, withWinPitching, WPA_DISCLAIMER, type GameEvent } from '../data/winTimeline'
import { TEAM_NAME } from '../data/seed'
import { intraView, isIntra, mirrorId, sideNames, withSideNames } from '../data/intrasquad'
import { cx } from '../lib/format'
import { readerDate } from '../lib/dates'
import { downloadGameImage } from '../lib/shareImage'
import { siteUrl } from '../lib/siteUrl'
import { gameMedia } from '../data/albums'
import { gameShareText, gameTitle, scoreQuery } from '../data/gameText'
import { gameNotes } from '../data/gameNotes'
import { withDefenseDetail } from '../data/gameNotesDefense'
import { oppPitchersOf, ourBattingBox, ourPitchingBox, type BoxOppPitcher } from '../data/boxScore'
import { hasOppName, oppBattingLines, oppTotals, type OppBattingLine } from '../data/opponent'
import { buildScoresheet } from '../data/scoresheet'
import { PBP_FILTER_LABEL, PBP_FILTERS, pbpFilterSets, type PbpFilter } from '../data/pbpFilter'
import { InningGrid } from '../components/game/InningGrid'
import { GameNotesCard } from '../components/game/GameNotesCard'
import { GameMediaCard } from '../components/game/GameMediaCard'
import { SharePanel } from '../components/game/SharePanel'
import { OpponentScoutCard } from '../components/game/OpponentScoutCard'
import { usePinned } from '../components/game/usePinned'
import { Broadcast } from '../components/ui/Broadcast'
import { buildFeed, seasonHrBefore } from '../data/broadcast'
import { confirmLeave } from '../lib/unsaved'
import { usePageTitle } from '../lib/pageTitle'

export { resultBadge } from '../components/ui/ResultBadge'

/** What the game check (data/audit.ts) actually looks at, so 已核對 never claims more than it checked. */
const AUDIT_SCOPE = '出局順序、逐球與結果、得分代碼、打點與得分、盜壘次數與跑壘紀錄'

const posChip = 'inline-flex items-center justify-center h-5 min-w-8 px-1.5 rounded-[6px] bg-surface-2 text-[11px] font-medium text-ink-2 tnum shrink-0'
const nameBtn = 'min-w-0 h-9 pointer-fine:h-7 truncate text-left text-[13px] font-medium text-ink hover:underline underline-offset-2 cursor-pointer'
const halfLabel = (r: AppearanceRow) => (r.inning ? `第${r.inning}局${r.half === 'bottom' ? '下' : '上'}` : '')

/** 當日登錄名單: starters, who came in (with the logged kind / inning / replaced player) and who sat. */
function DayRosterCard({ a, hasRoster, reentry, onPlayer }: { a: GameAppearances; hasRoster: boolean; reentry: boolean; /** absent: the names lead nowhere (a reader the 球員 pages are closed to) */ onPlayer?: (r: { name: string }) => void }) {
  // without a saved roster the bench is unknown, so 未上場 only shows when there is something to list
  const showBench = !a.inferred || a.bench.length > 0
  const group = (title: string, count: number, body: ReactNode) => (
    <section className="px-5 py-4 min-w-0">
      <h4 className="text-[11px] font-medium text-muted mb-2">{title} <span className="tnum">{count}</span></h4>
      {body}
    </section>
  )
  const none = <p className="text-[12px] text-muted">—</p>
  const who = (r: { name: string }) => (onPlayer ? <button type="button" className={nameBtn} onClick={() => onPlayer(r)}>{r.name}</button> : <span className="min-w-0 truncate text-[13px] font-medium text-ink">{r.name}</span>)
  // 替補上場: the people who came in (a 雙換人's new pitcher once, in the half he came in); 換守位 after them
  const seen = new Set<string>()
  const ins = a.subs.filter((r) => !r.move && !seen.has(`${r.name}|${halfLabel(r)}`) && !!seen.add(`${r.name}|${halfLabel(r)}`))
  const subRows = [...ins, ...a.subs.filter((r) => r.move)]
  const entered = new Set(ins.map((r) => r.name)).size
  return (
    <Card title="當日登錄名單" flush
      subtitle={!a.inferred ? onPlayer && '點球員看個人檔案' : hasRoster ? '登錄名單沒有填先發，先發與替補由紀錄推定' : '這場沒有登錄名單，先發與替補由紀錄推定'}
      action={<span className="flex items-center gap-2 flex-wrap justify-end">{reentry && <Badge variant="outline">允許再上場</Badge>}{a.bench.length > 1 && <RosterSortToggle />}</span>}>
      <div className={cx('grid grid-cols-1 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]', showBench ? 'md:grid-cols-3' : 'md:grid-cols-2')}>
        {group('先發', a.starters.length, a.starters.length ? (
          <ul className="flex flex-col">
            {a.starters.map((r) => (
              <li key={r.name} className="flex items-center gap-2.5 min-h-9 pointer-fine:min-h-8">
                <PlateBadge size={22} active={r.order !== undefined}>{r.order ?? 'P'}</PlateBadge>
                <span className={posChip}>{r.pos || '—'}</span>
                {who(r)}
              </li>
            ))}
          </ul>
        ) : <p className="text-[12px] text-muted">打席沒有棒次，推不出先發</p>)}
        {group('替補上場', entered, a.subs.length ? (
          <ul className="flex flex-col">
            {subRows.map((r, i) => (
              <li key={`${r.name}-${i}`} className="flex items-center gap-x-2 gap-y-0.5 flex-wrap min-h-9 pointer-fine:min-h-8 py-1">
                {who(r)}
                {r.move ? <Badge variant="outline">換守位</Badge> : r.kind ? <Badge variant={r.kind === 'P' ? 'accent' : 'neutral'}>{SUB_KIND_LABEL[r.kind]}</Badge> : r.pos && <span className={posChip}>{r.pos}</span>}
                <span className="text-[12px] text-muted tnum">{[halfLabel(r), r.move ? r.pos && `改守 ${r.pos}` : r.replaced && `替 ${r.replaced}`, !r.move && r.kind === 'DEF' && r.pos].filter(Boolean).join('・')}</span>
              </li>
            ))}
          </ul>
        ) : none)}
        {showBench && group('未上場', a.bench.length, a.bench.length ? (
          <div className="flex flex-wrap gap-1.5">
            {a.bench.map((n) => (onPlayer
              ? <button key={n} type="button" onClick={() => onPlayer({ name: n })} className="h-9 pointer-fine:h-7 px-2.5 rounded-full border border-border text-[12px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink cursor-pointer transition-colors motion-reduce:transition-none">{n}</button>
              : <span key={n} className="inline-flex items-center h-7 px-2.5 rounded-full border border-border text-[12px] font-medium text-ink-2">{n}</span>))}
          </div>
        ) : <p className="text-[12px] text-muted">到場的人都上場了</p>)}
      </div>
    </Card>
  )
}

function LineScore({ s, usName = TEAM_NAME }: { s: GameSummary; /** our side's name (a 隊內賽's stored side) */ usName?: string }) {
  // (every inning a column; a game being recorded leaves the innings not reached yet blank)
  const n = Math.max(s.game.innings ?? 0, s.lineUs.length, s.lineOpp.length)
  // each team's E is the errors that team made (ours from our fielding lines, theirs from our batters reaching on 失誤)
  const opp = { name: s.game.opponent, line: boardLine(s, 'opp'), r: s.runsOpp, h: s.hitsOpp, e: s.errorsOpp, us: false }
  const us = { name: usName, line: boardLine(s, 'us'), r: s.runsUs, h: s.hitsUs, e: s.errorsUs, us: true }
  const top = s.game.homeAway === '主' ? opp : us
  const bottom = s.game.homeAway === '主' ? us : opp
  // a phone: the compact board (the teams' marks, R H E pinned at the right edge) so the final score is on screen without
  // scrolling sideways (2026-11-27 audit: R/H/E were cut off at 390 px; /live already did this)
  const narrow = useMediaQuery('(max-width: 639px)')
  const mark = (t: typeof us) => (t.us || isIntra(s.game) ? <TeamLogo size={18} /> : <OppMark name={t.name} size={18} />)
  return (
    <LineScoreBoard innings={n} compact={narrow} top={{ name: top.name, line: top.line, r: top.r, h: top.h, e: top.e, us: top.us, mark: mark(top) }} bottom={{ name: bottom.name, line: bottom.line, r: bottom.r, h: bottom.h, e: bottom.e, us: bottom.us, mark: mark(bottom) }} />
  )
}

// (the order of a newspaper's box score: on a phone the first seven columns show, and a game's 2B 3B HR are nearly all 0 —
//  2026-12-22: the runs batted in, the walks and the strikeouts were off the screen)
const boxBat: Column<BattingLine>[] = [
  { key: 'name', header: '打者', className: 'font-medium' }, { key: 'ab', header: 'AB', align: 'right' }, { key: 'r', header: 'R', align: 'right' }, { key: 'h', header: 'H', align: 'right' }, { key: 'rbi', header: 'RBI', align: 'right' }, { key: 'bb', header: 'BB', align: 'right' },
  { key: 'so', header: 'SO', align: 'right' }, { key: 'h2', header: '2B', align: 'right' }, { key: 'h3', header: '3B', align: 'right' }, { key: 'hr', header: 'HR', align: 'right' }, { key: 'sb', header: 'SB', align: 'right' }, { key: 'pa', header: 'PA', align: 'right' },
  { key: 'pitches', header: '用球', align: 'right' }, { key: 'avg', header: 'AVG', align: 'right', format: (v) => f3(v as number | null) },
  // 獲勝機率增加值 in this game (percentage points)
  { key: 'wpa', header: 'WPA', align: 'right', format: (v) => signedPts(v as number | null) },
]
// (a win in the team colour, a loss plain: as on 球員's 逐場投球)
const decisionBadges = (r: PitchingLine) => (
  <span className="inline-flex gap-1">{r.w > 0 && <Badge variant="accent">勝</Badge>}{r.l > 0 && <Badge variant="outline">敗</Badge>}{r.sv > 0 && <Badge variant="accent">救援</Badge>}{r.hld > 0 && <Badge>中繼</Badge>}</span>
)
const decisionText = (r: PitchingLine) => [r.w > 0 && '勝', r.l > 0 && '敗', r.sv > 0 && '救援', r.hld > 0 && '中繼'].filter(Boolean).join(' ')
// 對方投手: the stints that faced us (a name or hand change starts a new one)
const boxOppPit: Column<BoxOppPitcher>[] = [
  { key: 'label', header: '對方投手', className: 'font-medium' },
  { key: 'pa', header: '面對打者', align: 'right' }, { key: 'h', header: 'H', align: 'right' }, { key: 'bb', header: '四死', align: 'right' },
  { key: 'k', header: 'K', align: 'right' }, { key: 'pc', header: '用球', align: 'right' },
]
const boxPit: Column<PitchingLine>[] = [
  // the name cell stays the bare name (tools/gamesim matches it); the decisions get their own column
  { key: 'name', header: '投手', className: 'font-medium' }, { key: 'w', header: '勝敗', sortable: false, format: (_, r) => decisionBadges(r), text: (_, r) => decisionText(r) }, { key: 'outs', header: 'IP', align: 'right', format: (_, r) => r.ipDisplay }, { key: 'h', header: 'H', align: 'right' }, { key: 'r', header: 'R', align: 'right' }, { key: 'er', header: 'ER', align: 'right' },
  { key: 'bb', header: 'BB', align: 'right' }, { key: 'k', header: 'K', align: 'right' }, { key: 'bf', header: 'BF', align: 'right' }, { key: 'pc', header: 'PC', align: 'right' }, { key: 'strikes', header: '好球', align: 'right' }, { key: 'hbp', header: 'HBP', align: 'right' },
  { key: 'era', header: 'ERA', align: 'right', format: (v) => f2(v as number | null) }, { key: 'cswPct', header: 'CSW%', align: 'right', format: (v) => pct(v as number | null) }, { key: 'wpa', header: 'WPA', align: 'right', format: (v) => signedPts(v as number | null) },
]
const boxOpp: Column<OppBattingLine>[] = [
  { key: 'label', header: '對方打者', className: 'font-medium' }, { key: 'slot', header: '棒次', align: 'right', format: (v) => (v as number | undefined) ?? '—' }, { key: 'ab', header: 'AB', align: 'right' }, { key: 'r', header: 'R', align: 'right' }, { key: 'h', header: 'H', align: 'right' }, { key: 'rbi', header: 'RBI', align: 'right' },
  { key: 'bb', header: 'BB', align: 'right' }, { key: 'so', header: 'SO', align: 'right' }, { key: 'h2', header: '2B', align: 'right' }, { key: 'h3', header: '3B', align: 'right' }, { key: 'hr', header: 'HR', align: 'right' }, { key: 'hbp', header: 'HBP', align: 'right' },
  { key: 'sb', header: 'SB', align: 'right' }, { key: 'pa', header: 'PA', align: 'right' }, { key: 'pitches', header: '用球', align: 'right' }, { key: 'avg', header: 'AVG', align: 'right', format: (v) => f3(v as number | null) },
]

/** 打擊 as the box score or the 逐局表: remembered on this device (every read and write may fail: private mode). */
type BoxView = 'table' | 'grid'
const BOX_VIEW_KEY = 'bafin.gameBox.v1'
const readBoxView = (): BoxView => { try { return localStorage.getItem(BOX_VIEW_KEY) === 'grid' ? 'grid' : 'table' } catch { return 'table' } }
const writeBoxView = (v: BoxView) => { try { localStorage.setItem(BOX_VIEW_KEY, v) } catch { /* ignore */ } }
const BOX_VIEWS = [{ value: 'table' as const, label: '成績表' }, { value: 'grid' as const, label: '逐局表' }]

/** Model note under the chart: what it was built from, and when to read it with care. */
function winNotes(trainGames: number, trainPas: number, rules: string, approxHalves: number, halves: number): string[] {
  const out = [trainGames
    ? `模型依我隊 ${trainGames} 場比賽（雙方共 ${trainPas} 個打席）建立，假設兩隊實力相當；${rules}。`
    : `模型還沒有我隊有壘上紀錄的比賽可以用，目前全用業餘比賽的預設值，假設兩隊實力相當；${rules}。`]
  if (approxHalves) out.push(`這場有 ${approxHalves} 個半局沒有完整的壘上紀錄，那幾段依打擊結果推估。`)
  if (halves < 60) out.push('比賽還不多，模型大多用預設值，數字僅供參考。')
  return out
}


export type GameTab = 'summary' | 'box' | 'bat' | 'pit' | 'feed' | 'roster'

/**
 * One game: score, then 摘要 (the recap, checkable), 攻守成績 (box score), 逐球 for each side, and the 當日登錄名單.
 * `sheet` is the quick view over the games list; `page` is the full game page (/games/:id) with the score and the
 * tabs pinned while reading. Recorders can correct the game from either.
 */
/**
 * The 逐球 tabs' 關鍵打席 chip shows the 本場關鍵 5 打席 (data/winTimeline keyPlays); a game without them has no such chip.
 */
export function GameView({ summary: given, mode, onClose, initialTab = 'summary', inning }: { summary: GameSummary; mode: 'sheet' | 'page'; onClose: () => void; initialTab?: GameTab; inning?: number }) {
  const s = useStats()
  // a game being recorded says 比賽進行中 (and links to 即時比分) instead of 勝／敗; the list is refreshed while the page is open
  const { ids: liveIds, known: liveKnown } = useLiveGames()
  const current = useMemo(() => withLiveResult(given, liveIds), [given, liveIds])
  const live = current.result === 'live'
  // (until the list has been read once, a game of today or yesterday may still be in progress: no 勝／敗 yet)
  const unsure = !liveKnown && !live && mayBeLive(current.game)
  usePageTitle(gameTitle(current, TEAM_NAME))
  const navigate = useNavigate()
  // where the 球員 pages ask for an account (the 校隊's and 霸龍's sites), a visitor's names are plain text: a tap used to end
  // at 「登入後就看得到這一頁」 (2026-12-22)
  const mayRead = useAccess().level >= (findNavItem('/players')?.level ?? 0)
  const openPlayer = mayRead ? (r: { name: string }) => navigate(`/players?player=${encodeURIComponent(r.name)}`) : undefined
  const openPitcher = mayRead ? (r: { name: string }) => navigate(`/players?player=${encodeURIComponent(r.name)}&tab=pitching`) : undefined
  const tapNote = mayRead ? '點球員看個人檔案' : undefined
  const [tab, setTab] = useState<GameTab>(initialTab)
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn'; lines: string[] } | null>(null)
  const [showIssues, setShowIssues] = useState(false)
  const base = useDataStore((st) => st.base)
  const sortMode = useRosterSort()
  const saveGame = useDataStore((st) => st.saveGame)
  const deleteGame = useDataStore((st) => st.deleteGame)
  const cloud = useDataStore((st) => st.cloud)
  const albums = useDataStore((st) => st.albums)
  // Editing is for signed-in recorders. Without Supabase there is no account system and the data only lives in this browser.
  const canEdit = !cloud.configured || (!!cloud.user && cloud.isEditor)
  const canEditAlbums = useDataStore((s) => s.canEditAlbums())
  const id = current.game.id
  const media = useMemo(() => gameMedia(albums, id), [albums, id])
  const [sharing, setSharing] = useState(false)
  const [story, setStory] = useState(false)
  // 修改資料: how many saves this round (the editor restarts from the saved game each time) and where it was
  const [editRound, setEditRound] = useState(0)
  const editView = useRef<EditorView | undefined>(undefined)
  const [boxView, setBoxView] = useState<BoxView>(readBoxView)
  const pickBoxView = (v: BoxView) => { setBoxView(v); writeBoxView(v) }
  const [filter, setFilter] = useState<PbpFilter>('all')
  const editable = !current.game.isDemo ? extractGame(base, id) : null
  // 逐球紀錄: a 紀錄員 or 管理者 taps a plate appearance and 修改資料 opens on it (anyone else: the rows do nothing)
  const openPa = editable && canEdit && !editing ? (side: 'bat' | 'pit', index: number) => {
    editView.current = { tab: side, paView: 'tap', sel: { side, index } }
    setNotice(null); setEditRound(0); setEditing(true)
  } : undefined
  // this game's rows from every game (whatever the filter; a 隊內賽's other side too); season counts from the team's games
  const ds = s.full
  const official = useMemo(() => intraView(s.full, 'exclude'), [s.full])
  const intra = isIntra(current.game)
  const names = sideNames(current.game, TEAM_NAME)
  // (隊內賽) the other side: its batters' and its pitchers' box, from its view of the game (data/intrasquad.ts)
  const other = useMemo(() => {
    if (!intra) return null
    const mid = mirrorId(id)
    const game = ds.games.find((g) => g.id === mid)
    const bat = ds.batting.filter((p) => p.gameId === mid), pit = ds.pitching.filter((p) => p.gameId === mid)
    return game ? { bat: ourBattingBox(ds, bat, undefined, game.dayRoster?.starters), pit: ourPitchingBox(pit, [game]) } : null
  }, [intra, id, ds])
  // batting-order slot (a 代跑 who never batted sits in the slot he ran for), then first appearance (data/boxScore.ts:
  // the lines 即時比分's Box Score shows too)
  const boxB = useMemo(() => ourBattingBox(ds, ds.batting.filter((p) => p.gameId === id), undefined, current.game.dayRoster?.starters), [id, ds, current.game.dayRoster])
  const pbpBat = useMemo(() => ds.batting.filter((p) => p.gameId === id), [id, ds])
  const pbpPit = useMemo(() => ds.pitching.filter((p) => p.gameId === id), [id, ds])
  // 獲勝機率: this game's events, its key plays, and WPA on the box score and the 逐球 rows
  const win = useWinData()
  const winEvents = useMemo(() => win.events.get(id) ?? [], [win, id])
  const keys = useMemo(() => keyPlays(winEvents, 5), [winEvents])
  const keyRows = useMemo(() => keyRowSets(keys), [keys])
  const winRows = useMemo(() => ({ bat: rowWins(pbpBat, win.bat), pit: rowWins(pbpPit, win.pit) }), [pbpBat, pbpPit, win])
  const [modelNote, setModelNote] = useState(false)
  const boxBatRows = useMemo(() => withWinBatting(boxB, pbpBat, win), [boxB, pbpBat, win])
  // pitchers in the order they pitched (not by innings)
  const boxP = useMemo(() => withWinPitching(ourPitchingBox(pbpPit, [current.game]), pbpPit, win), [pbpPit, current.game, win])
  const oppLines = useMemo(() => oppBattingLines(pbpPit), [pbpPit])
  const oppPit = useMemo(() => oppPitchersOf(pbpBat), [pbpBat])
  const oppTot = useMemo(() => oppTotals(pbpPit), [pbpPit])
  const oppNamed = useMemo(() => pbpPit.some(hasOppName), [pbpPit])
  const innings = Math.max(current.lineUs.length, current.lineOpp.length)
  const sheetUs = useMemo(() => buildScoresheet(pbpBat, 'bat', { innings, subs: current.game.dayRoster?.subs, starters: current.game.dayRoster?.starters }), [pbpBat, innings, current.game.dayRoster])
  const sheetOpp = useMemo(() => buildScoresheet(pbpPit, 'pit', { innings }), [pbpPit, innings])
  const statUs = useMemo(() => { const m = new Map(boxB.map((l) => [l.name, l])); return (n: string) => m.get(n) }, [boxB])
  const statOpp = useMemo(() => { const m = new Map(oppLines.map((l) => [l.label, { ab: l.ab, h: l.h, rbi: l.rbi }])); return (n: string) => m.get(n) }, [oppLines])
  const notes = useMemo(() => withDefenseDetail(gameNotes(current, ds), ds.fielding.filter((f) => f.gameId === id), pbpPit), [current, ds, id, pbpPit])
  const sets = useMemo(() => ({ bat: pbpFilterSets(pbpBat, 'bat', keyRows.bat), pit: pbpFilterSets(pbpPit, 'pit', keyRows.pit) }), [pbpBat, pbpPit, keyRows])
  // 待核對 is the recorders' to-do: only 紀錄員／管理者 see it (2026-11-27, the user's call — a parent reading a game page saw
  // 「3 項待核對」 and 「已核對：…」)
  const issues = useMemo(() => (canEdit ? auditGame(pbpBat, pbpPit) : []), [canEdit, pbpBat, pbpPit])
  // 文字轉播: both sides in one story, with who ran where (the 逐球 tables stay the detailed view)
  // (隊內賽: 「我隊」「對方」 read as the two sides' names; no 本季第幾支 for a game the season does not count)
  const feed = useMemo(() => {
    if (tab !== 'feed') return []
    const f = buildFeed({ homeAway: current.game.homeAway, opponent: current.game.opponent, batting: pbpBat, pitching: pbpPit, subs: current.game.dayRoster?.subs, priorHr: intra ? undefined : seasonHrBefore(official, current.game) })
    return intra ? withSideNames(f, names) : f
  }, [tab, current.game, pbpBat, pbpPit, official, intra, names])
  // from the unfiltered dataset: the 守位 filter would hide substitutes
  const appearances = useMemo(() => gameAppearances(ds, current.game), [current.game, ds])
  const recap = useMemo(() => gameRecap(current, intra ? ds : official, names.us), [current, intra, ds, official, names.us])
  // 盜壘 counts higher than the runner plays show (left by an older editor): one confirmed click lowers them
  const repairs = useMemo(() => stealRepairs(pbpBat, pbpPit), [pbpBat, pbpPit])
  // every save here starts from a copy of the game: what changed in the cloud since then is read first and kept
  // (data/editMerge); where the two cannot be put together, the recorder says whose stands
  const withNewer = async (edit: GameEdit, opened: GameEdit): Promise<NewerMerge> => {
    if (!cloud.configured) return { edit, added: 0, taken: 0 }
    const now = await fetchCloudEdit(edit.game.id)
    const merged = now && mergeNewer(edit, opened, now)
    if (merged) return merged
    if (!window.confirm(now ? '這場在你修改的時候，別的裝置也加、刪或移動了打席，兩邊合不起來。\n\n用你這份存，那邊的修改會被蓋掉。要用你這份嗎？' : '這場在你修改的時候被刪除了。要用你這份存回去嗎？')) throw new Error('還沒儲存：雲端的這場和你這份合不起來。你的修改還留在這台裝置上。')
    return { edit, added: 0, taken: 0 }
  }
  const repairSteals = async () => {
    if (!editable || !repairs.length) return
    const list = repairs.map((f) => `第 ${f.inning} 局 ${f.name}：${f.from} → ${f.to}`).join('\n')
    if (!window.confirm(`依跑壘紀錄修正盜壘次數（只會調低、不會調高）：\n\n${list}\n\n確定要儲存嗎？`)) return
    const fixed = applyStealRepairs(editable.batting, editable.pitching, repairs)
    const fielding = reconcileFielding(editable.fielding, editable.game, { batting: editable.batting, pitching: editable.pitching }, fixed)
    try {
      const warnings = await saveGame((await withNewer({ ...editable, ...fixed, fielding }, editable)).edit)
      setNotice(warnings.length ? { kind: 'warn', lines: ['盜壘次數已修正並儲存。請核對：', ...warnings.map((w) => w.message)] } : { kind: 'ok', lines: [`盜壘次數已依跑壘紀錄修正（${repairs.length} 處），所有統計已重新計算。`] })
    } catch (e) { setNotice({ kind: 'warn', lines: [errorText(e)] }) }
  }
  // 自責／非自責 that differ from what the rules say (games recorded before the rules, or calls made by hand): shown to
  // recorders only, since a call by hand can be right (a muffed foul fly…); one confirmed click applies the rules
  const earnedFixes = useMemo(() => (editable && canEdit ? earnedRepairs(pbpPit) : []), [editable, canEdit, pbpPit])
  const earnedLabel = (c: 'R' | 'ER') => (c === 'ER' ? '自責' : '非自責')
  const repairEarned = async () => {
    if (!editable || !earnedFixes.length) return
    const list = earnedFixes.map((f) => `第 ${f.inning} 局 ${f.name}：${earnedLabel(f.from)} → ${earnedLabel(f.to)}${f.why ? `（${f.why}）` : ''}`).join('\n')
    if (!window.confirm(`依規則重新判定自責分：\n\n${list}\n\n確定要儲存嗎？`)) return
    try {
      const warnings = await saveGame((await withNewer({ ...editable, pitching: applyEarnedRepairs(editable.pitching, earnedFixes) }, editable)).edit)
      setNotice(warnings.length ? { kind: 'warn', lines: ['自責分已重新判定並儲存。請核對：', ...warnings.map((w) => w.message)] } : { kind: 'ok', lines: [`自責分已依規則重新判定（${earnedFixes.length} 分），防禦率等統計已重新計算。`] })
    } catch (e) { setNotice({ kind: 'warn', lines: [errorText(e)] }) }
  }
  // the calls were the recorder's on purpose: noted on those rows, never brought up again
  const keepEarned = async () => {
    if (!editable || !earnedFixes.length) return
    const rows = new Set(earnedFixes.map((f) => f.index))
    try {
      await saveGame((await withNewer({ ...editable, pitching: editable.pitching.map((p, i) => (rows.has(i) ? { ...p, note: [p.note, EARNED_BY_HAND_NOTE].filter(Boolean).join('；') } : p)) }, editable)).edit)
      setNotice({ kind: 'ok', lines: ['已記下：這幾分照你的判定，不會再提醒。'] })
    } catch (e) { setNotice({ kind: 'warn', lines: [errorText(e)] }) }
  }
  const flags = useMemo(() => {
    const bat = new Map<number, string[]>(), pit = new Map<number, string[]>()
    for (const i of issues) { const m = i.side === 'bat' ? bat : pit; m.set(i.index, [...(m.get(i.index) ?? []), i.message]) }
    return { bat, pit }
  }, [issues])
  // the part of the header that stays while reading, and where a jump has to stop (components/game/usePinned)
  const narrow = useMediaQuery('(max-width: 639px)')
  const bar = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null)
  usePinned(bar, body, mode === 'page', narrow)
  // open a half-inning in its 逐球 tab (from the recap, or a link with ?inning=)
  const [target, setTarget] = useState<number | undefined>(inning)
  const goInning = (side: 'bat' | 'pit', n: number) => { setTab(side); setTarget(n); setFilter('all') }
  const pickEvent = (e: GameEvent) => goInning(e.side, e.inning)
  // 相簿 2, 影片 2: show this game's own 照片與影片 card
  const [toMedia, setToMedia] = useState(false)
  const showMedia = () => { setTab('summary'); setToMedia(true) }
  useEffect(() => {
    if (!toMedia || tab !== 'summary') return
    setToMedia(false)
    const el = document.getElementById('game-media')
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }, [toMedia, tab])
  useEffect(() => {
    if (!target || (tab !== 'bat' && tab !== 'pit')) return
    const el = document.getElementById(`inning-${target}`)
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }, [target, tab])
  const shareImage = () => {
    const g = current.game
    downloadGameImage({
      teamName: TEAM_NAME, opponent: g.opponent, date: g.date, meta: [g.date, g.tournament, g.homeAway === '主' ? '主場' : '客場', g.venue].filter(Boolean).join('・'),
      result: current.result, liveWord: live ? resultText('live', id) : undefined, runsUs: current.runsUs, runsOpp: current.runsOpp, lineUs: shownLine(current, 'us'), lineOpp: shownLine(current, 'opp'), innings: Math.max(current.lineUs.length, current.lineOpp.length),
      hitsUs: current.hitsUs, hitsOpp: current.hitsOpp, errorsUs: current.errorsUs, errorsOpp: current.errorsOpp, weTop: g.homeAway === '客',
      lines: recap.map((l) => ({ label: l.label, text: l.text })),
      footer: `${TEAM_NAME} 數據平台${issues.length ? `・有 ${issues.length} 項待核對` : ''}`,
    })
  }
  // (a finished game's address ends with its score: data/gameText scoreQuery)
  const shareLink = siteUrl(`games/${encodeURIComponent(id)}`) + (live || unsure || current.game.status ? '' : scoreQuery(current))
  const shareText = useMemo(() => gameShareText({ teamName: TEAM_NAME, summary: current, recap, url: shareLink, videos: media.videos, issues: issues.length }), [current, recap, shareLink, media.videos, issues.length])
  const boxToggle = <Tabs size="sm" aria-label="打擊顯示方式" value={boxView} onChange={pickBoxView} items={BOX_VIEWS} />
  const batCard = boxView === 'grid'
    ? <Card title="打擊" subtitle="每一格是那一局的打席" action={boxToggle} flush><InningGrid sheet={sheetUs} side="bat" stat={statUs} onName={openPlayer && ((n) => openPlayer({ name: n }))} /></Card>
    : <Card title="打擊" subtitle={tapNote} action={boxToggle} flush><DataTable columns={boxBat} rows={boxBatRows} rowKey={(r) => r.name} onRowClick={openPlayer} dense /></Card>
  const pitCard = <Card title="投球" subtitle={canEdit && !current.game.isDemo ? '依上場順序；刺殺／助殺依打席推定，可到「修改資料 → 守備」修正' : '依上場順序'} flush><DataTable columns={boxPit} rows={boxP} rowKey={(r) => r.name} onRowClick={openPitcher} dense /></Card>
  const oppCard = (
    <Card title="對方打擊" subtitle={oppNamed ? '有記姓名的打者分開列' : '這場沒有記對方姓名，以棒次代替（同一棒的代打會合在一起）'} action={boxToggle} flush>
      {boxView === 'grid'
        ? <InningGrid sheet={sheetOpp} side="pit" stat={statOpp} />
        : <DataTable columns={boxOpp} rows={oppLines} rowKey={(r) => r.label} dense
            footer={{ label: '合計', pa: oppTot.pa, ab: oppTot.ab, r: oppTot.r, h: oppTot.h, h2: oppTot.h2, h3: oppTot.h3, hr: oppTot.hr, rbi: oppTot.rbi, bb: oppTot.bb, hbp: oppTot.hbp, so: oppTot.so, sb: oppTot.sb, pitches: oppTot.pitches, avg: f3(oppTot.avg) }} />}
    </Card>
  )
  // 逐球 filter chips: only those with something to show (a chip that empties falls back to 全部)
  const pbpSide = tab === 'pit' ? 'pit' : 'bat'
  const chipSets = sets[pbpSide]
  const chips = PBP_FILTERS.filter((f) => f === 'all' || (f === 'key' ? chipSets.key.size > 0 : chipSets[f].size > 0))
  const activeFilter: PbpFilter = chips.includes(filter) ? filter : 'all'
  const visible = activeFilter === 'all' ? undefined : chipSets[activeFilter]
  const filterTabs = chips.length > 1 && <Tabs size="sm" aria-label="篩選打席" value={activeFilter} onChange={setFilter} items={chips.map((f) => ({ value: f, label: PBP_FILTER_LABEL[f], ...(f === 'all' ? {} : { count: chipSets[f].size }) }))} />
  const filterBar = filterTabs && <div className="px-4 py-2.5 border-b border-border">{filterTabs}</div>
  const pbpSubtitle = (base: string) => (
    <>
      {activeFilter === 'all' ? base : `只顯示：${PBP_FILTER_LABEL[activeFilter]}（${visible!.size} 個打席）`}
      <span className="block">「1-1 後」是打出結果前的球數（壞球-好球）</span>
    </>
  )

  const tabs = [
    { value: 'summary' as const, label: '摘要' }, { value: 'feed' as const, label: '文字轉播' }, { value: 'box' as const, label: '攻守成績' },
    { value: 'bat' as const, label: '逐球・打擊', count: pbpBat.length }, { value: 'pit' as const, label: '逐球・投球', count: pbpPit.length },
    { value: 'roster' as const, label: '登錄名單' },
  ]
  const page = mode === 'page'
  // the full game page's score line is the page's one main heading (screen readers jump to it); in the quick view it sits under the list's
  const Title = page ? 'h1' : 'h2'
  // the header's parts, laid out twice below. A phone keeps one score line and the tabs pinned; the buttons, the date and the
  // pitchers scroll away (2026-12-22: the whole header stayed, about 40% of the screen with the bars). Wider: all of it stays.
  // On a screen too short for either (a phone on its side, a page zoomed in) nothing is pinned.
  // (z 4: over the fade at the edge of a wide table, which is 3)
  const pinned = cx('sticky [@media(max-height:480px)]:static z-[4] bg-surface border-b border-border', page ? 'top-[var(--topbar-h)] -mx-4 md:-mx-10' : 'top-0')
  const dateLine = <div className="text-[12px] text-muted tnum">{readerDate(current.game.date)}・{current.game.tournament}・{intra ? `${names.us}${current.game.homeAway === '主' ? '後攻' : '先攻'}` : current.game.homeAway === '主' ? '主場' : '客場'}{current.game.venue ? `・${current.game.venue}` : ''}{gameTimeText(current.game) ? `・${gameTimeText(current.game)}` : ''}</div>
  const badges = <span className="inline-flex items-center gap-1.5">{intra && !live ? <Badge>隊內賽</Badge> : unsure ? <PendingBadge /> : resultBadge(current.result, current.game.id)}{current.game.isDemo && <Badge variant="outline">示範</Badge>}</span>
  const liveLink = live && <Link to="/live" className="inline-flex items-center min-h-9 text-[13px] font-medium text-accent-text underline underline-offset-2">看即時比分</Link>
  const who = !!(current.game.winningPitcher || current.game.losingPitcher || current.game.savePitcher || current.game.holds?.length || current.game.recorder) && (
    <p className="text-[12px] text-ink-2 flex flex-wrap gap-x-3">
      {current.game.winningPitcher && <span><span className="text-muted">勝投</span> {current.game.winningPitcher}</span>}
      {current.game.losingPitcher && <span><span className="text-muted">敗投</span> {current.game.losingPitcher}</span>}
      {current.game.savePitcher && <span><span className="text-muted">救援</span> {current.game.savePitcher}</span>}
      {!!current.game.holds?.length && <span><span className="text-muted">中繼</span> {current.game.holds.join('、')}</span>}
      {current.game.recorder && <span><span className="text-muted">紀錄</span> {current.game.recorder}</span>}
    </p>
  )
  const actions = (
    <>
      {!page && <Button variant="ghost" size="sm" icon={<Maximize2 />} to={`/games/${encodeURIComponent(id)}`} title="開啟完整比賽頁（可分享、可直接連到某一局）">完整頁</Button>}
      <Button variant="ghost" size="sm" icon={<Share2 />} onClick={() => setSharing(true)} aria-haspopup="dialog" title="複製比分、戰報摘要和網址，貼到 LINE 群組">分享</Button>
      {(pbpBat.length > 0 || pbpPit.length > 0) && <Button variant="ghost" size="sm" icon={<Smartphone />} onClick={() => setStory(true)} title="做一張球員這一場的成績圖，分享到 Instagram 限時動態">限動</Button>}
      <Button variant="ghost" size="sm" icon={<Printer />} to={`/print/game/${encodeURIComponent(id)}`} title="印出這場的傳統記分表（A4 橫式），也能存成 PDF">列印</Button>
      {media.photos.length === 1 ? <Button variant="ghost" size="sm" icon={<Camera />} href={media.photos[0].url} title="開啟這場的相簿">相簿</Button> : media.photos.length > 1 ? <Button variant="ghost" size="sm" icon={<Camera />} onClick={showMedia} title="這場有多本相簿">相簿 {media.photos.length}</Button> : null}
      {media.videos.length === 1 ? <Button variant="ghost" size="sm" icon={<Video />} href={media.videos[0].url} title="開啟這場的比賽影片（新分頁）">影片</Button> : media.videos.length > 1 ? <Button variant="ghost" size="sm" icon={<Video />} onClick={showMedia} title="這場有多段影片">影片 {media.videos.length}</Button> : null}
      {editable && !editing && canEdit && (
        <>
          <Button variant="outline" size="sm" icon={<Pencil />} onClick={() => { setNotice(null); setEditing(true) }} title="修改這場比賽的輸入資料（僅登入的紀錄員）">修改資料</Button>
          <Button variant="ghost" size="sm" icon={<Trash2 />} aria-label="刪除這場比賽" title="刪除這場比賽" className="text-critical-text hover:text-critical-text" disabled={cloud.pushing}
            onClick={() => { if (window.confirm(`確定刪除 ${id}（${current.game.date} vs ${current.game.opponent}）？這會移除這場所有打席與守備紀錄，無法復原。`)) void deleteGame(id).then(onClose).catch((e) => setNotice({ kind: 'warn', lines: [e instanceof Error ? e.message : String(e)] })) }} />
        </>
      )}
    </>
  )
  const closeButton = <Button variant="ghost" size="sm" onClick={() => { if (confirmLeave()) onClose() }} aria-label={page ? '回比賽列表' : '關閉'} icon={<X />} />
  const viewTabs = <Tabs size="sm" aria-label="檢視" value={tab} onChange={(t) => { setTab(t); setTarget(undefined); setFilter('all') }} items={tabs} />
  const check = issues.length > 0 ? (
    <button type="button" onClick={() => setShowIssues((v) => !v)} className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] text-[12px] font-medium bg-[color-mix(in_srgb,var(--warning)_14%,transparent)] text-ink cursor-pointer"><AlertTriangle className="size-3.5 text-warning-text" />{issues.length} 項待核對</button>
  ) : canEdit ? <span className="inline-flex items-center gap-1.5 text-[12px] text-muted"><CheckCircle2 className="size-3.5 text-good-text" />已核對：{AUDIT_SCOPE}</span> : null
  return (
    <>
      {narrow ? (
        <>
          {/* (-mb-6: the page's own gap between its parts, so the two read as one header) */}
          <div className={cx('bg-surface px-5 pt-3 flex flex-col gap-2', page && '-mx-4 -mb-6')}>
            <div className="flex items-center justify-end gap-1 flex-wrap -mr-2">{actions}</div>
            {dateLine}
            {liveLink}
          </div>
          <div ref={bar} className={cx(pinned, 'px-5 pt-1 pb-2.5 flex flex-col gap-1.5')}>
            <div className="flex items-center gap-2">
              <Title className="flex-1 min-w-0 flex items-center gap-2 text-[18px] font-semibold tracking-[-0.02em] leading-7 text-ink">
                <span className="min-w-0 truncate">{names.us}</span> <span className="shrink-0 tnum">{current.runsUs}<span className="text-muted mx-1">:</span>{current.runsOpp}</span> <span className="min-w-0 truncate">{current.game.opponent}</span>
                <span className="shrink-0 inline-flex">{badges}</span>
              </Title>
              <span className="shrink-0 -mr-2">{closeButton}</span>
            </div>
            {!editing && viewTabs}
          </div>
        </>
      ) : (
        <div ref={bar} className={cx(pinned, 'px-5 md:px-6 pt-5 pb-3 flex flex-col gap-3', page && 'md:px-10')}>
          <div className="flex flex-row items-start justify-between gap-4">
            {/* (a tablet: the buttons take a second row before the score is squeezed into three) */}
            <div className="min-w-[20rem] shrink-[6]">
              {dateLine}
              <Title className="text-[20px] md:text-[22px] font-semibold tracking-[-0.02em] leading-7 text-ink mt-1 flex items-center gap-x-3 gap-y-1 flex-wrap">
                <span>{names.us} <span className="tnum">{current.runsUs}</span><span className="text-muted mx-1.5">:</span><span className="tnum">{current.runsOpp}</span> {current.game.opponent}</span>
                {badges}
                {liveLink}
              </Title>
              {who && <div className="mt-1.5">{who}</div>}
            </div>
            <div className="flex items-center gap-1 flex-wrap justify-end">{actions}{closeButton}</div>
          </div>
          {!editing && <div className="flex items-center gap-3 flex-wrap">{viewTabs}{check}</div>}
        </div>
      )}
      <div ref={body} className={cx('flex flex-col gap-5 [&>*]:shrink-0', page ? 'pb-5 sm:pt-5' : 'px-5 md:px-6 py-5')}>
        {narrow && (who || (!editing && check)) && <div className="-mb-1 flex flex-col items-start gap-2">{who}{!editing && check}</div>}
        <Sheet open={sharing} onClose={() => setSharing(false)} ariaLabel="分享" side="bottom" desktopFrom="sm" panelClassName="sm:max-w-lg">
          <SharePanel text={shareText} link={shareLink} onImage={shareImage} onClose={() => setSharing(false)} />
        </Sheet>
        <StoryDialog open={story} onClose={() => setStory(false)} gameId={id} />
        {notice && (
          <div role="status" className={cx('flex items-start gap-2 rounded-[var(--radius-sm)] border px-3 py-2.5 text-[13px] text-ink', notice.kind === 'ok' ? 'border-[color-mix(in_srgb,var(--good)_35%,transparent)] bg-[color-mix(in_srgb,var(--good)_8%,transparent)]' : 'border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)]')}>
            {notice.kind === 'ok' ? <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-good-text" /> : <AlertTriangle className="size-4 shrink-0 mt-0.5 text-warning-text" />}
            <ul className="flex flex-col gap-0.5">{notice.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          </div>
        )}
        {editing && editable ? (
          // after a save the editor stays open on what was being fixed: it starts again from the saved game (key), at the
          // same tab and plate appearance (view); 結束修改 goes back to the game page
          <GameEditor key={editRound} initial={editable} roster={rosterNames(base.roster, sortMode)} busy={cloud.pushing}
            view={editView.current} onViewChange={(v) => { editView.current = v }}
            savedNote={editRound > 0 ? (notice?.kind === 'warn' ? '已儲存，請看上方的提醒' : '已儲存，可以繼續修改') : undefined}
            onCancel={() => { setEditing(false); setEditRound(0); editView.current = undefined }}
            onSave={async (edit, opened) => {
              const m = await withNewer(edit, opened), newer = newerText(m)
              const warnings = await saveGame(m.edit)
              // (saved: the editor that opens next starts clean, with no 接著改 offer)
              writeEditDraft(edit.game.id, null)
              setEditRound((n) => n + 1)
              setNotice(warnings.length ? { kind: 'warn', lines: [`已儲存。${newer}請核對：`, ...warnings.map((w) => w.message)] } : { kind: 'ok', lines: [newer ? `已儲存。${newer}` : '已儲存，所有統計已重新計算。'] })
            }}
            onDelete={async () => { await deleteGame(id); onClose() }} />
        ) : (
          <>
            {showIssues && issues.length > 0 && (
              <ul className="rounded-[var(--radius-sm)] border border-border divide-y divide-[var(--border)] text-[12px]">
                {issues.map((i, k) => <li key={k} className="px-3 py-2 flex gap-2 items-start"><AlertTriangle className="size-3.5 text-warning-text shrink-0 mt-0.5" /><button type="button" className="text-left text-ink hover:underline cursor-pointer" onClick={() => setTab(i.side)}>{i.message}</button></li>)}
                {repairs.length > 0 && (
                  <li className="px-3 py-2.5 flex flex-col gap-2 bg-surface-2/50">
                    <span className="text-ink-2">盜壘次數比跑壘紀錄多 {repairs.length} 處：{repairs.map((f) => `${f.name} ${f.from}→${f.to}`).join('、')}。這通常是舊版「修改資料」重複計算造成的。</span>
                    {editable && canEdit
                      ? <Button size="sm" variant="outline" className="self-start" disabled={cloud.pushing} onClick={() => void repairSteals()}>依跑壘紀錄修正盜壘次數</Button>
                      : <span className="text-muted">登入紀錄員帳號後可以一鍵修正。</span>}
                  </li>
                )}
              </ul>
            )}
            {earnedFixes.length > 0 && (
              <div className="rounded-[var(--radius-sm)] border border-border bg-surface-2/50 px-3 py-2.5 flex flex-col gap-2 text-[12px]">
                <span className="font-medium text-ink">自責分判定：有 {earnedFixes.length} 分和規則判定不同</span>
                <ul className="flex flex-col gap-0.5 text-ink-2">
                  {earnedFixes.map((f) => <li key={f.index}>第 {f.inning} 局 {f.name}：目前{earnedLabel(f.from)}，依規則是<span className="font-medium text-ink">{earnedLabel(f.to)}</span>{f.why ? `（${f.why}）` : ''}</li>)}
                </ul>
                <span className="text-muted">系統依失誤、捕逸把這半局重建一次來判定（規則 9.16）。如果是你刻意的判定（例如漏接界外飛球讓打者多了機會），可以不用理會；這段只有紀錄員看得到。</span>
                <span className="flex items-center gap-2 flex-wrap">
                  <Button size="sm" variant="outline" disabled={cloud.pushing} onClick={() => void keepEarned()}>這是我的判定，不用再提醒</Button>
                  <Button size="sm" variant="ghost" disabled={cloud.pushing} onClick={() => void repairEarned()}>依規則重新判定自責分</Button>
                </span>
              </div>
            )}
            <LineScore s={current} usName={names.us} />
            {tab === 'summary' && (
              <FindingTiles title="本場重點" note={issues.length ? <span className="text-[12px] text-warning-text">這場有 {issues.length} 項待核對，依目前紀錄</span> : undefined}
                items={recap.map((l) => ({ tag: l.label, name: l.name, figure: l.figure, unit: l.unit, facts: l.facts,
                  ...(l.inning && l.side ? { onPick: () => goInning(l.side!, l.inning!), hint: '看逐球' }
                    : l.player && mayRead ? { href: `/players?player=${encodeURIComponent(l.player)}${l.kind === 'pitch' ? '&tab=pitching' : ''}`, hint: '看球員' } : {}) }))} />
            )}
            {tab === 'summary' && !intra && (
              <>
                <Card title="獲勝機率走勢" subtitle={`${TEAM_NAME}每個打席後的獲勝機率。描述這場發生了什麼，不代表預測能力。`}
                  action={<Button variant="ghost" size="sm" icon={<Info />} aria-expanded={modelNote} onClick={() => setModelNote((v) => !v)}>模型說明</Button>}>
                  <div className="flex flex-col gap-3">
                    <WinProbChart events={winEvents} rows={{ bat: pbpBat, pit: pbpPit }} teamName={TEAM_NAME} resultLabel={resultText(current.result, id)} live={live} onPick={pickEvent} />
                    {winEvents.length > 0 && (
                      <div className="flex flex-col gap-0.5 text-[12px] text-muted">
                        {winNotes(win.coverage.trainGames, win.coverage.trainPas, winRulesText(win.rules), win.approxHalves.get(id) ?? 0, win.model.run.sample.halves).map((t) => <p key={t}>{t}</p>)}
                      </div>
                    )}
                    {modelNote && <div className="border-t border-border pt-4"><WinModelNote win={win} /></div>}
                  </div>
                </Card>
                {keys.length > 0 && (
                  <Card title="本場關鍵 5 打席" subtitle="依獲勝機率變化排序。描述這場發生了什麼，不代表預測能力。">
                    <KeyPlays events={keys} rows={{ bat: pbpBat, pit: pbpPit }} onPick={pickEvent} />
                  </Card>
                )}
              </>
            )}
            {tab === 'summary' && (
              <>
                {other && <p className="text-[13px] font-semibold text-ink -mb-2">{names.us}</p>}
                {batCard}
                {pitCard}
                {other && <>
                  <p className="text-[13px] font-semibold text-ink -mb-2">{names.opp}</p>
                  <Card title="打擊" subtitle={tapNote} flush><DataTable columns={boxBat} rows={other.bat} rowKey={(r) => r.name} onRowClick={openPlayer} dense /></Card>
                  <Card title="投球" subtitle="依上場順序" flush><DataTable columns={boxPit} rows={other.pit} rowKey={(r) => r.name} onRowClick={openPitcher} dense /></Card>
                </>}
                <GameNotesCard sections={notes} />
                <GameMediaCard gameId={id} canEdit={canEditAlbums} />
              </>
            )}
            {tab === 'box' && (
              <>
                {other && <p className="text-[13px] font-semibold text-ink -mb-2">{names.us}</p>}
                {batCard}
                {pitCard}
                {other ? <>
                  <p className="text-[13px] font-semibold text-ink -mb-2">{names.opp}</p>
                  <Card title="打擊" subtitle={tapNote} flush><DataTable columns={boxBat} rows={other.bat} rowKey={(r) => r.name} onRowClick={openPlayer} dense /></Card>
                  <Card title="投球" subtitle="依上場順序" flush><DataTable columns={boxPit} rows={other.pit} rowKey={(r) => r.name} onRowClick={openPitcher} dense /></Card>
                </> : oppCard}
                {!other && oppPit.length > 0 && <Card title="對方投手" subtitle="依上場順序；沒填姓名的照左右投分開" flush><DataTable columns={boxOppPit} rows={oppPit} rowKey={(r) => r.key} dense /></Card>}
                <GameNotesCard sections={notes} />
                {!intra && current.game.opponent.trim() && <OpponentScoutCard ds={official} opponent={current.game.opponent} title={`歷來對 ${current.game.opponent}`} />}
              </>
            )}
            {tab === 'bat' && <Card title={`${intra ? names.us : '我隊'}打擊・逐球紀錄`} subtitle={pbpSubtitle(`每一列是一個打席，依局數分組${openPa ? '；點一列直接修改那個打席' : ''}${winRows.bat.size ? `；WPA ${WPA_DISCLAIMER}` : ''}`)} action={<PitchLegend />} flush>{filterBar}<BattingPlayByPlay pas={pbpBat} flags={flags.bat} visible={visible} wording="phrase" win={winRows.bat} onOpen={openPa && ((i) => openPa('bat', i))} /></Card>}
            {tab === 'pit' && <Card title={`${intra ? names.us : '我隊'}投手・逐球紀錄`} subtitle={pbpSubtitle(`${intra ? names.opp : '對方'}每個打席；換投以分隔線標示${openPa ? '；點一列直接修改那個打席' : ''}${winRows.pit.size ? `；WPA ${WPA_DISCLAIMER}` : ''}`)} action={<PitchLegend />} flush>{filterBar}<PitchingPlayByPlay pas={pbpPit} flags={flags.pit} visible={visible} wording="phrase" win={winRows.pit} onOpen={openPa && ((i) => openPa('pit', i))} /></Card>}
            {tab === 'feed' && <Broadcast halves={feed} weTop={current.game.homeAway === '客'} theirs={intra ? names.opp : undefined} allOpen />}
            {tab === 'roster' && <DayRosterCard a={{ ...appearances, bench: sortNames(appearances.bench, base.roster, sortMode) }} hasRoster={hasRosterNames(current.game.dayRoster)} reentry={!!current.game.dayRoster?.reentry} onPlayer={openPlayer} />}
            {current.game.note && <p className="text-[12px] text-muted">{current.game.note}</p>}
          </>
        )}
      </div>
    </>
  )
}

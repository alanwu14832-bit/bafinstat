import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { usePageFilters } from '../hooks/usePageFilters'
import { useSearchParams } from 'react-router-dom'
import { useSwipeStep } from '../hooks/useSwipeStep'
import { useOpenGame } from '../hooks/useOpenGame'
import { median, previousSeason, sameGroup } from '../data/radar'
import { SEASON_START, seasonHeader } from '../data/seasons'
import { useHistory } from '../hooks/useHistory'
import { PlayerCareer } from '../components/ui/PlayerCareer'
import { filterGames } from '../data/filters'
import { opponentLabel } from '../data/intrasquad'
import { ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Download, ImagePlus, Pencil, Share2, Smartphone, X } from 'lucide-react'
import { PlayerPhotoDialog, StoryDialog } from '../components/ui/lazy'
import { usePlayerPhotos } from '../hooks/usePlayerPhotos'
import { useAccess } from '../hooks/useAccess'
import { PageHeader } from '../components/layout/PageHeader'
import { Section, SectionNav } from '../components/layout/SectionNav'
import { activeFilterCount } from '../components/layout/FilterBar'
import { scopeText, useNavigateWithFilters } from '../components/layout/FilterChips'
import { downloadCompareImage, downloadPercentileImage, downloadPlayerImage } from '../lib/shareImage'
import { usePrefersReducedMotion } from '../hooks/useMediaQuery'
import { canSharePicture } from '../lib/savePicture'
import { TEAM_NAME } from '../data/seed'
import { StoryRow } from '../components/ui/SeasonHero'
import { RosterSortToggle, useRosterSort } from '../components/ui/RosterSortToggle'
import { sortRoster } from '../data/rosterSort'
import { playerStories } from '../data/stories'
import { PlateBadge } from '../components/ui/Scoreboard'
import { StatHint } from '../components/ui/StatHint'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { PlayerPicker, type PickerRow } from '../components/ui/PlayerPicker'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/Select'
import { CompletenessCard } from '../components/ui/CompletenessCard'
import { RegistrationEditor } from '../components/ui/RegistrationEditor'
import { Tabs } from '../components/ui/Tabs'
import { seasonOf } from '../data/registrations'
import { useDataStore } from '../store/data'
import { StatGroup, StatTile } from '../components/ui/StatTile'
import { SplitsCard } from '../components/ui/SplitsCard'
import { BattedBallTable } from '../components/ui/BattedBallTable'
import { minOutsPitched, minPlateAppearances, outsGapText, paGapText } from '../data/qualify'
import { DataTable, type Column } from '../components/ui/DataTable'
import { SpeedCard } from '../components/ui/SpeedCard'
import { pitchesOf, speedSummary } from '../data/speeds'
import { EmptyState } from '../components/ui/EmptyState'
import { DemoBanner } from '../components/ui/DemoBanner'
import { RadarCard } from '../components/charts/lazy'
import { PercentileCard } from '../components/charts/PercentileBars'
import { ComparePicker } from '../components/ui/ComparePicker'
import { CompareGrid, type ComparePlayer } from '../components/ui/CompareGrid'
import { BAT_METRICS, BAT_PCT, BAT_SAMPLE_LIKE, comparePr, compareRows, PCT_POOL_MIN, percentileRows, PIT_METRICS, PIT_PCT, PIT_SAMPLE_LIKE, teamPool, type Metric } from '../data/playerMetrics'
import { SprayChart } from '../components/charts/SprayChart'
import { LineChartCard } from '../components/charts/lazy'
import { useStats } from '../hooks/useStats'
import { DEFAULT_FILTERS, isPA, type BattingPA } from '../data/types'
import { pointDate, seasonBreaks, seasonStarts, spansSeasons } from '../data/timeScale'
import { addPitchingLines, battingLines, ipDisplay, pitchingByGame, resultText, sprayCounts, type BattingLine, type PitchingLine } from '../data/stats'
import { FindingTiles } from '../components/ui/FindingTiles'
import { PaGridCard } from '../components/charts/PaGridCard'
import { SprayFilterCard } from '../components/charts/SprayFilterCard'
import { playerBatFindings, playerPitFindings } from '../data/findings'
import { playerGamePAs } from '../data/playerView'
import { paContexts, platoonRows } from '../data/splits'
import { f2, f3, pct0, percentile, posLabel, shortDate } from '../lib/fmt'
import { cx } from '../lib/format'
import { usePageTitle } from '../lib/pageTitle'
import { PlayerBackdrop, PlayerPhotoPlanes } from '../components/ui/PlayerArt'
import { RollingNumber } from '../components/motion/RollingNumber'

// 編輯名單 reads Excel (data/rosterImport → xlsx, 160 KB gzipped): fetched when a 紀錄員 opens it, not with the page
const RosterEditor = lazy(() => import('../components/ui/RosterEditor').then((m) => ({ default: m.RosterEditor })))

/** His plate appearances, plus the ones he ran for (代跑: the run and steals are his). */
const ranOrBatted = (p: BattingPA, name: string) => p.batter === name || p.runner === name

interface GameLogRow { id: string; date: string; opponent: string; pa: number; ab: number; h: number; h2: number; h3: number; hr: number; rbi: number; bb: number; so: number; sb: number; avg: string; isDemo: boolean }
/** One game on the mound: that game's line, with the season ERA after it. */
interface PitchLogRow { id: string; date: string; opponent: string; dec: string; outs: number; ip: string; bf: number; h: number; r: number; er: number; bb: number; k: number; pc: number; era: string; isDemo: boolean }
type PlayerTab = 'batting' | 'pitching' | 'career'

const hand = (b?: string) => (b ? (b === 'L' ? '左打' : b === 'S' ? '左右開弓' : '右打') : '')

/** 隊內百分位 as bars (default) or the radar: each reader's own choice, remembered on this device */
type PctView = 'bars' | 'radar'
const PCT_VIEW_KEY = 'bafin.players.pctView'
/** The player last opened on this device: most visits are a player looking himself up (2026-11-27 audit: the page opened on
 *  whoever had the most plate appearances). */
const LAST_PLAYER_KEY = 'bafin.players.last.v1'
const readLastPlayer = (): string => { try { return localStorage.getItem(LAST_PLAYER_KEY) ?? '' } catch { return '' } }
const writeLastPlayer = (name: string) => { try { localStorage.setItem(LAST_PLAYER_KEY, name) } catch { /* private mode: just this visit */ } }
/** Below this many plate appearances (batters faced) the percentiles, the batted-ball profile and the splits say so in one
 *  line instead of a page of 「—」: 規定打席 for the games so far (3 batters a game for a pitcher), at most 10. */
const SAMPLE_FLOOR = 10
const readPctView = (): PctView => { try { return localStorage.getItem(PCT_VIEW_KEY) === 'radar' ? 'radar' : 'bars' } catch { return 'bars' } }
const writePctView = (v: PctView) => { try { localStorage.setItem(PCT_VIEW_KEY, v) } catch { /* private mode: just this visit */ } }
/** the most teammates compared with the main player (9 in all) */
const MAX_COMPARE = 8

/** a real minus sign on a number below zero (a FIP of −3.02) */
const minus = (t: string) => t.replace(/^-(?=[\d.])/, '−')

/** One side of a comparison row: the better number stands out (accent pill, bold, ▲ towards the label), the other fades. */
function CompareValue({ text, state, side }: { text: string; state: 'win' | 'lose' | 'tie' | 'more'; side: 'a' | 'b' }) {
  // more chances (G / PA / IP) is not better: just bolder, without the pill
  if (state === 'more') return <span className="inline-block px-2.5 py-0.5 tnum font-semibold text-ink">{minus(text)}<span className="sr-only">（較多）</span></span>
  if (state === 'win') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 tnum font-semibold text-ink bg-[color-mix(in_srgb,var(--accent)_22%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--accent)_55%,transparent)]">
        {side === 'b' && <span aria-hidden className="text-[10px] text-accent-text">◀</span>}{minus(text)}{side === 'a' && <span aria-hidden className="text-[10px] text-accent-text">▶</span>}
        <span className="sr-only">（較佳）</span>
      </span>
    )
  }
  return <span className={cx('inline-block px-2.5 py-0.5 tnum', state === 'lose' ? 'text-muted' : 'text-ink-2')}>{minus(text)}</span>
}

function CompareRows<T>({ a, b, metrics }: { a?: T; b?: T; metrics: Metric<T>[] }) {
  return (
    <>
      {metrics.map((m) => {
        const va = a ? m.get(a) : null, vb = b ? m.get(b) : null
        const na = va ?? null, nb = vb ?? null
        const better = na !== null && nb !== null && na !== nb ? (m.lowerBetter ? (na < nb ? 'a' : 'b') : (na > nb ? 'a' : 'b')) : null
        return (
          <tr key={m.label} className="border-t border-border">
            <td className="px-3 py-1 text-right"><CompareValue text={na === null ? '—' : m.fmt(na)} state={better === null ? 'tie' : better === 'a' ? (m.volume ? 'more' : 'win') : 'lose'} side="a" /></td>
            <td className="px-2 py-1.5 text-center text-[12px] text-muted whitespace-nowrap"><StatHint label={m.label}>{m.label}</StatHint></td>
            <td className="px-3 py-1 text-left"><CompareValue text={nb === null ? '—' : m.fmt(nb)} state={better === null ? 'tie' : better === 'b' ? (m.volume ? 'more' : 'win') : 'lose'} side="b" /></td>
          </tr>
        )
      })}
    </>
  )
}

function CompareTable({ a, b, pa, pb, names, only }: { a?: BattingLine; b?: BattingLine; pa?: PitchingLine; pb?: PitchingLine; names: [string, string]; only: PlayerTab }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px] border-collapse">
        <thead><tr className="text-[12px] text-muted"><th className="px-4 h-9 text-right font-medium">{names[0]}</th><th className="px-3 h-9 font-medium" /><th className="px-4 h-9 text-left font-medium">{names[1]}</th></tr></thead>
        <tbody>
          {only === 'batting' ? <CompareRows a={a} b={b} metrics={BAT_METRICS} /> : <CompareRows a={pa} b={pb} metrics={PIT_METRICS} />}
        </tbody>
      </table>
    </div>
  )
}

export function PlayersPage() {
  const s = useStats()
  const [params, setParams] = useSearchParams()
  const openGame = useOpenGame()
  // current players first, then the 球員排序 (背號 or 姓氏) chosen on the site; 上一位／下一位 follow it too
  const sortMode = useRosterSort()
  const roster = useMemo(() => sortRoster(s.dataset.roster, sortMode), [s.dataset.roster, sortMode])
  const names = useMemo(() => roster.map((p) => p.name), [roster])
  const requested = params.get('player')
  // without a player in the link, open on the one with the most plate appearances (or batters faced) in the
  // filtered games, not on whoever is first on the roster and may have no numbers at all
  const busiest = useMemo(() => {
    const n = new Map<string, number>()
    for (const p of s.batting) if (p.batter && isPA(p)) n.set(p.batter, (n.get(p.batter) ?? 0) + 1)
    for (const p of s.pitching) if (p.pitcher && isPA(p)) n.set(p.pitcher, (n.get(p.pitcher) ?? 0) + 1)
    return [...n.entries()].filter(([name]) => names.includes(name)).sort((a, b) => b[1] - a[1])[0]?.[0]
  }, [s.batting, s.pitching, names])
  const [selected, setSelected] = useState<string>(() => { const last = readLastPlayer(); return requested && names.includes(requested) ? requested : names.includes(last) ? last : busiest ?? names[0] ?? '' })
  const [open, setOpen] = useState(false)
  const nameBtn = useRef<HTMLButtonElement>(null)
  // 比較: teammates in the link (?cmp=A&cmp=B), known names only, never the main player, at most 8. One of them = the
  // two-column table and the radar overlay as before; two or more = the comparison grid.
  const cmpParams = params.getAll('cmp')
  const compareList = useMemo(() => [...new Set(cmpParams)].filter((n) => names.includes(n) && n !== selected).slice(0, MAX_COMPARE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cmpParams.join('\u0000'), names, selected])
  const compare = compareList.length === 1 ? compareList[0] : ''
  usePageTitle(names.length ? (compareList.length ? `比較 ${[selected, ...compareList].join('、')}` : selected) : null)
  const multi = compareList.length >= 2
  const setCompareList = (list: string[]) => setParams((prev) => {
    const n = new URLSearchParams(prev)
    n.delete('cmp'); for (const c of list.slice(0, MAX_COMPARE)) n.append('cmp', c)
    if (selected) n.set('player', selected)
    return n
  }, { replace: true })
  const setCompare = (name: string) => setCompareList(name ? [name] : [])
  const [pctView, setPctViewState] = useState<PctView>(readPctView)
  const setPctView = (v: PctView) => { setPctViewState(v); writePctView(v) }
  const [editingRoster, setEditingRoster] = useState(false)
  const [showRegs, setShowRegs] = useState(false)
  const [story, setStory] = useState(false)
  // 球員卡照片 (2026-12-05): 管理者 add them; everyone sees them
  const [photoEdit, setPhotoEdit] = useState(false)
  const photos = usePlayerPhotos()
  const access = useAccess()
  const cardWords = useRef<HTMLDivElement>(null)
  const [rosterView, setRosterView] = useState<'all' | 'reg'>('all')
  const base = useDataStore((st) => st.base)
  const filters = usePageFilters()
  const goWithFilters = useNavigateWithFilters()
  // every game, for the 生涯 tab, the 里程碑 story and the all-time streak rank
  const history = useHistory()
  const setFilters = useDataStore((st) => st.setFilters)
  const statParams = s.params
  const cloud = useDataStore((st) => st.cloud)
  const saveRoster = useDataStore((st) => st.saveRoster)
  const registrations = useDataStore((st) => st.registrations)
  const registrationsSupported = useDataStore((st) => st.registrationsSupported)
  const registrationsRead = useDataStore((st) => st.registrationsRead)
  const saveRegistration = useDataStore((st) => st.saveRegistration)
  const deleteRegistration = useDataStore((st) => st.deleteRegistration)
  const canEdit = !cloud.configured || (!!cloud.user && cloud.isEditor)
  // a player opened from a link or picked from the list is the one this device opens on next time
  useEffect(() => { if (requested && names.includes(requested)) { setSelected(requested); writeLastPlayer(requested) } }, [requested, names])
  // (the roster arrived after the page did: open on the remembered player, else the busiest)
  useEffect(() => {
    if (!names.length || names.includes(selected)) return
    const last = readLastPlayer()
    setSelected(names.includes(last) ? last : busiest ?? names[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names, busiest])

  const byName = useMemo(() => new Map(s.batters.map((b) => [b.name, b])), [s.batters])
  const pitchByName = useMemo(() => new Map(s.pitchers.map((p) => [p.name, p])), [s.pitchers])
  const fieldByName = useMemo(() => new Map(s.fielders.map((f) => [f.name, f])), [s.fielders])
  const player = roster.find((p) => p.name === selected)
  const bat = byName.get(selected)
  const pit = pitchByName.get(selected)
  const fld = fieldByName.get(selected)
  const index = names.indexOf(selected)
  const cmpBat = compare ? byName.get(compare) : undefined
  const cmpPit = compare ? pitchByName.get(compare) : undefined
  const cmpPlayer = compare ? roster.find((p) => p.name === compare) : undefined

  // (a 隊內賽 too when the filter counts them: his side's view of it)
  const gameLog: GameLogRow[] = useMemo(() => s.allSummaries.map((g) => {
    const pas = s.batting.filter((p) => p.gameId === g.game.id && ranOrBatted(p, selected))
    const l = battingLines(s.dataset, pas).find((x) => x.name === selected)
    if (!l) return null
    return { id: g.game.id, date: g.game.date, opponent: opponentLabel(g.game), pa: l.pa, ab: l.ab, h: l.h, h2: l.h2, h3: l.h3, hr: l.hr, rbi: l.rbi, bb: l.bb, so: l.so, sb: l.sb, avg: f3(l.avg), isDemo: !!g.game.isDemo }
  }).filter((r): r is GameLogRow => r !== null).reverse(), [s.allSummaries, s.batting, s.dataset, selected])

  // Radar: this player's team percentile on six axes. The second shape is someone or something to compare
  // with — never a flat 50; the median is the dashed ring. Every shape sits on the same ruler: PR against the
  // qualified teammates in the current filter, so moving outward always means better than more of the team.
  const AXES: Array<{ key: keyof BattingLine; label: string; invert?: boolean; fmt: (v: number | null) => string }> = [
    { key: 'avg', label: '打擊率', fmt: f3 }, { key: 'obp', label: '上壘率', fmt: f3 }, { key: 'slg', label: '長打率', fmt: f3 },
    { key: 'kPct', label: '避免三振', invert: true, fmt: (v) => `K% ${pct0(v)}` }, { key: 'bbPct', label: '選球', fmt: (v) => `BB% ${pct0(v)}` }, { key: 'hardPct', label: '強擊', fmt: (v) => `Hard% ${pct0(v)}` },
  ]
  const RECENT = 5
  const pool = useMemo(() => s.batters.filter((b) => b.pa >= 1), [s.batters])
  const recentBat = useMemo(() => {
    if (gameLog.length <= RECENT) return undefined
    const ids = gameLog.slice(0, RECENT).map((g) => g.id)
    const l = battingLines(s.dataset, s.batting.filter((p) => ids.includes(p.gameId) && ranOrBatted(p, selected)), statParams).find((x) => x.name === selected)
    return l && l.pa >= 1 ? l : undefined
  }, [gameLog, s.dataset, s.batting, selected, statParams])
  const group = useMemo(() => sameGroup(s.dataset.roster, selected), [s.dataset.roster, selected])
  const groupPool = useMemo(() => (group ? pool.filter((b) => group.names.has(b.name)) : []), [group, pool])
  const prev = useMemo(() => previousSeason(s.games[s.games.length - 1]?.date), [s.games])
  // When the filter already covers that season (e.g. 全部), "last season" would overlap what is on screen.
  const spansPrev = !!prev && s.games.some((g) => g.date >= prev.from && g.date <= prev.to)
  const lastBat = useMemo(() => {
    if (!prev || spansPrev) return undefined
    // same filters as the page, with the date range moved to the season before
    const ids = new Set(filterGames(s.dataset, { ...filters, from: prev.from, to: prev.to }).games.map((g) => g.id))
    const pas = s.dataset.batting.filter((p) => ids.has(p.gameId) && ranOrBatted(p, selected) && (!filters.position.length || filters.position.includes(p.pos ?? '')))
    const l = battingLines(s.dataset, pas, statParams).find((x) => x.name === selected)
    return l && l.pa >= 1 ? l : undefined
  }, [prev, spansPrev, s.dataset, filters, selected, statParams])

  type Basis = 'recent' | 'pos' | 'last' | 'team'
  const bases: Array<{ value: Basis; label: string; short: string; line?: Partial<Record<keyof BattingLine, unknown>>; why: string; note: (v: string) => string }> = [
    { value: 'recent', label: `近 ${RECENT} 場`, short: `近 ${RECENT} 場`, line: recentBat, why: `出賽不到 ${RECENT + 1} 場`, note: (v) => v },
    {
      value: 'pos', label: group ? `同守位（${group.group}中位）` : '同守位中位', short: group ? `${group.group}中位` : '同守位',
      line: group && groupPool.length >= 3 ? Object.fromEntries(AXES.map((a) => [a.key, median(groupPool.map((b) => b[a.key] as number | null))])) : undefined,
      why: group ? `${group.group}不到 3 人達 3 打席` : '名單沒填主守位', note: (v) => `${v}（${groupPool.length} 人中位）`,
    },
    { value: 'last', label: prev ? `上一季（${prev.label}）` : '上一季', short: prev ? prev.label : '上一季', line: lastBat, why: spansPrev ? (SEASON_START === 1 ? '篩選跨年，先在上方選單一年份' : `篩選跨${seasonHeader()}，先在上方選單一個${seasonHeader()}`) : '沒有上一季的資料', note: (v) => `${v}（${prev?.label}）` },
    { value: 'team', label: '全隊平均', short: '全隊平均', line: s.team, why: '', note: (v) => `全隊 ${v}` },
  ]
  const [basisPick, setBasisPick] = useState<Basis | ''>('')
  const basis = bases.find((b) => b.value === basisPick && b.line) ?? bases.find((b) => b.line)
  const radar = (() => {
    const vals = (a: (typeof AXES)[number]) => pool.map((x) => x[a.key] as number | null)
    const pr = (v: number | null | undefined, a: (typeof AXES)[number]) => (v === undefined ? 0 : percentile(v, vals(a), a.invert))
    // rank among qualified teammates, 1 = best
    const rank = (v: number | null, a: (typeof AXES)[number]) => {
      const xs = vals(a).filter((x): x is number => x !== null)
      return v === null ? '' : `隊內第 ${xs.filter((x) => (a.invert ? x < v : x > v)).length + 1}／${xs.length}`
    }
    const second = cmpBat ?? basis?.line
    return AXES.map((a) => {
      const mine = bat ? (bat[a.key] as number | null) : null
      const theirs = second ? ((second[a.key] as number | null | undefined) ?? null) : null
      return {
        axis: a.label, player: bat ? pr(mine, a) : 0, other: second ? pr(theirs, a) : 0,
        playerDetail: `${a.fmt(mine)}（${rank(mine, a)}）`,
        otherDetail: cmpBat ? `${a.fmt(theirs)}（${rank(theirs, a)}）` : basis ? basis.note(a.fmt(theirs)) : '',
      }
    })
  })()

  // 隊內百分位 (bars): against the teammates with PA ≥ 10 / BF ≥ 10 in the filtered games (everyone who played when
  // fewer than 5 qualify)
  const batPool = useMemo(() => teamPool(s.batters, (l) => l.pa, PCT_POOL_MIN.bat), [s.batters])
  const pitPool = useMemo(() => teamPool(s.pitchers, (l) => l.bf, PCT_POOL_MIN.pit), [s.pitchers])
  const batPct = useMemo(() => (bat ? percentileRows(bat, batPool.pool, BAT_PCT) : []), [bat, batPool])
  const pitPct = useMemo(() => (pit ? percentileRows(pit, pitPool.pool, PIT_PCT) : []), [pit, pitPool])
  // one head count everywhere (the percentile card, its image and the comparison): the whole pool, the player included,
  // the same N as 「隊內第 3／N」
  const batPoolNote = batPool.relaxed
    ? `這段期間不到 5 位隊友達 ${PCT_POOL_MIN.bat} 打席，改和所有有打席的 ${batPool.pool.length} 位打者比；圓圈裡是 PR（100＝隊內最佳）`
    : `和這段期間 PA ≥ ${PCT_POOL_MIN.bat} 的 ${batPool.pool.length} 位打者比；圓圈裡是 PR（100＝隊內最佳），不是和其他球隊比`
  const pitPoolNote = pitPool.relaxed
    ? `這段期間不到 5 位投手面對 ${PCT_POOL_MIN.pit} 位打者，改和所有有投球的 ${pitPool.pool.length} 位投手比；圓圈裡是 PR（100＝隊內最佳）`
    : `和這段期間面對 ${PCT_POOL_MIN.pit} 位以上打者的 ${pitPool.pool.length} 位投手比；圓圈裡是 PR（100＝隊內最佳），不是和其他球隊比`
  const PCT_FOOTNOTE = '灰色＝樣本太少'

  // 多人比較 (and the two-player table's image): the main player first, then the chosen teammates
  const comparePlayers = (kind: PlayerTab): ComparePlayer[] => [selected, ...compareList].map((n) => {
    const p = roster.find((x) => x.name === n)
    const b = byName.get(n), pl = pitchByName.get(n)
    return kind === 'batting'
      ? { name: n, number: p?.number, note: b ? `${b.pa} 打席` : '', none: b ? undefined : '無打擊紀錄', small: !!b && b.pa < PCT_POOL_MIN.bat }
      : { name: n, number: p?.number, note: pl ? `${pl.ipDisplay} 局` : '', none: pl ? undefined : '無投球紀錄', small: !!pl && pl.bf < PCT_POOL_MIN.pit }
  })
  const compareTableRows = (kind: PlayerTab) => (kind === 'batting'
    ? compareRows([selected, ...compareList].map((n) => byName.get(n)), BAT_METRICS, comparePr(batPool.pool, BAT_PCT, BAT_SAMPLE_LIKE))
    : compareRows([selected, ...compareList].map((n) => pitchByName.get(n)), PIT_METRICS, comparePr(pitPool.pool, PIT_PCT, PIT_SAMPLE_LIKE)))
  const comparePoolNote = (kind: PlayerTab) => (kind === 'batting'
    ? `隊內百分位：和這段期間${batPool.relaxed ? '所有有打席' : ` PA ≥ ${PCT_POOL_MIN.bat} `}的 ${batPool.pool.length} 位打者比`
    : `隊內百分位：和這段期間${pitPool.relaxed ? '所有有投球' : `面對 ${PCT_POOL_MIN.pit} 位以上打者`}的 ${pitPool.pool.length} 位投手比`)
  // the names the comparison picker offers: those with numbers on this tab, in the site's order
  const comparable = (kind: PlayerTab) => names.filter((n) => (kind !== 'pitching' ? (byName.get(n)?.pa ?? 0) >= 1 : (pitchByName.get(n)?.bf ?? 0) + (pitchByName.get(n)?.outs ?? 0) > 0))

  // 長時間軸 (2026-12-04): across seasons the cumulative lines start again each season (a divider says where)
  const trend = useMemo(() => {
    const rows = [...gameLog].reverse()
    const multi = spansSeasons(rows.map((r) => r.date))
    const first = seasonStarts(rows.map((r) => r.date))
    return rows.map((_, i) => {
      const ids = rows.slice(multi ? first[i] : 0, i + 1).map((r) => r.id)
      const l = battingLines(s.dataset, s.batting.filter((p) => ids.includes(p.gameId) && ranOrBatted(p, selected))).find((x) => x.name === selected)
      return { id: rows[i].id, date: rows[i].date, name: pointDate(rows[i].date, multi), AVG: Number((l?.avg ?? 0).toFixed(3)), OPS: Number((l?.ops ?? 0).toFixed(3)) }
    })
  }, [gameLog, s.batting, s.dataset, selected])
  const trendBreaks = useMemo(() => (spansSeasons(trend.map((t) => t.date)) ? seasonBreaks(trend) : undefined), [trend])

  // 重點 / 每一場的每一個打席 (數據呈現改版 A＋C, 2026-12-02)
  const batPlatoon = useMemo(() => {
    const rows = s.batting.filter((p) => p.batter === selected)
    const t = rows.length ? platoonRows(rows, paContexts(s.dataset, 'bat'), 'bat', s.dataset.roster)[0] : undefined
    return t ? { L: { pa: t.L.pa, ops: t.L.ops }, R: { pa: t.R.pa, ops: t.R.ops } } : undefined
  }, [s.batting, s.dataset, selected])
  const teamFpct = useMemo(() => { const x = s.fielders.reduce((a, f) => ({ ok: a.ok + f.po + f.a, tc: a.tc + f.tc }), { ok: 0, tc: 0 }); return x.tc ? x.ok / x.tc : null }, [s.fielders])
  const batFindings = useMemo(() => (bat ? playerBatFindings({ bat, team: s.team, pool: batPool.pool, platoon: batPlatoon, field: fld, teamFpct }) : []), [bat, s.team, batPool, batPlatoon, fld, teamFpct])
  const pitFindings = useMemo(() => (pit ? playerPitFindings({ pit, teamPitch: s.teamPitch, pool: pitPool.pool }) : []), [pit, s.teamPitch, pitPool])
  const paCells = useMemo(() => playerGamePAs(s.batting, selected), [s.batting, selected])
  const paGames = useMemo(() => {
    const byId = new Map(s.allSummaries.map((g) => [g.game.id, g]))
    return [...gameLog].reverse().map((g) => { const sm = byId.get(g.id); return { id: g.id, date: g.date, opponent: g.opponent, text: sm ? `${sm.runsUs} 比 ${sm.runsOpp} ${resultText(sm.result, g.id)}` : '' } })
  }, [gameLog, s.allSummaries])

  // 投球: his games on the mound, newest first, each with the ERA he had after it (decisions 勝・敗・救援・中繼 per game)
  const outings = useMemo(() => {
    const by = pitchingByGame(s.pitching, s.games, statParams)
    return s.allSummaries.flatMap((g) => { const l = by.get(g.game.id)?.get(selected); return l ? [{ g, l }] : [] })
  }, [s.pitching, s.games, s.allSummaries, selected, statParams])
  const pitchLog: PitchLogRow[] = useMemo(() => outings.map(({ g, l }, i) => ({
    id: g.game.id, date: g.game.date, opponent: opponentLabel(g.game), dec: l.w ? '勝' : l.l ? '敗' : l.sv ? '救援' : l.hld ? '中繼' : '', outs: l.outs, ip: l.ipDisplay, bf: l.bf, h: l.h, r: l.r, er: l.er, bb: l.bb, k: l.k, pc: l.pc,
    era: f2(addPitchingLines(outings.slice(0, i + 1).map((o) => o.l), statParams).era), isDemo: !!g.game.isDemo,
  })).reverse(), [outings, statParams])
  const pitchTrend = useMemo(() => {
    const dates = outings.map((o) => o.g.game.date)
    const multi = spansSeasons(dates)
    const first = seasonStarts(dates)
    return outings.map(({ g }, i) => {
      const l = addPitchingLines(outings.slice(multi ? first[i] : 0, i + 1).map((o) => o.l), statParams)
      return { id: g.game.id, date: g.game.date, name: pointDate(g.game.date, multi), ERA: Number((l.era ?? 0).toFixed(2)), WHIP: Number((l.whip ?? 0).toFixed(2)) }
    })
  }, [outings, statParams])
  const pitchTrendBreaks = useMemo(() => (spansSeasons(pitchTrend.map((t) => t.date)) ? seasonBreaks(pitchTrend) : undefined), [pitchTrend])
  // where the batters he faced hit the ball
  const pitchSpray = useMemo(() => sprayCounts(s.pitching.filter((p) => p.pitcher === selected)), [s.pitching, selected])
  // 球速: only for a pitcher with a measured pitch in the filtered games
  const speed = useMemo(() => speedSummary(pitchesOf(s.pitching, selected)), [s.pitching, selected])
  const speedGames = useMemo(() => [...pitchLog].reverse(), [pitchLog])
  // 情境拆分: only his own plate appearances (not the ones he pinch-ran on) / the batters he faced
  const splitBat = useMemo(() => s.batting.filter((p) => p.batter === selected), [s.batting, selected])
  const splitPit = useMemo(() => s.pitching.filter((p) => p.pitcher === selected), [s.pitching, selected])
  // 大專規程 minimums for the games in the filter, and how far he is from them
  const games = s.summary.games
  const needPA = minPlateAppearances('college', games)
  const needOuts = minOutsPitched('college', games)
  const batFloor = Math.min(SAMPLE_FLOOR, needPA), pitFloor = Math.min(SAMPLE_FLOOR, 3 * Math.max(1, games))
  const qualPA = `規定打席 ${needPA}・${bat && bat.pa >= needPA ? '已達' : `還差 ${paGapText(bat?.pa ?? 0, needPA)}`}`
  const qualIP = `規定局數 ${ipDisplay(needOuts).replace(/\.0$/, '')}・${pit && pit.outs >= needOuts ? '已達' : `還差 ${outsGapText(pit?.outs ?? 0, needOuts)}`}`
  // 打擊／投球 tabs: from the link (?tab=pitching from the 投球 page), else what he has numbers for
  const tabParam = params.get('tab')
  // without a tab in the link: a pitcher (his 主守位 on the roster) opens on his pitching — he batted twice, his card led with
  // a batting line (2026-11-27 audit); anyone else on his batting, unless he only pitched
  const tab: PlayerTab = tabParam === 'pitching' || tabParam === 'batting' || tabParam === 'career' ? tabParam : pit && (!bat || player?.primaryPos === 'P') ? 'pitching' : 'batting'
  const setTab = (t: PlayerTab) => setParams((prev) => { const n = new URLSearchParams(prev); n.set('tab', t); if (selected) n.set('player', selected); return n }, { replace: true })
  const stories = useMemo(() => (selected ? playerStories(selected, { dataset: s.dataset, summaries: s.summaries, batting: s.batting, pitching: s.pitching, params: statParams, history }) : []), [selected, s.dataset, s.summaries, s.batting, s.pitching, statParams, history])
  // 球員卡照片: the card shows them where the player has any; the stories and the compare picker then sit under the photo
  const photo = player ? photos.photos.get(player.name) : undefined
  const lower = !!player
  const canPhoto = cloud.configured && access.level >= 3 && !access.pending

  // 成績卡: a share image of the numbers on screen, with the period and sample written on it
  const sharePlayer = () => {
    if (!player) return
    const filteredBat = byName.get(selected), filteredPit = pitchByName.get(selected)
    const lines: string[] = []
    const career = tab === 'career'
    const bat = career ? careerBat : filteredBat
    const pit = career ? careerPit : filteredPit
    if (bat) lines.push(`打擊：${bat.g} 場 ${bat.pa} 打席、${bat.ab} 打數 ${bat.h} 安，${bat.hr} 全壘打、${bat.rbi} 打點、${bat.sb} 盜壘`, `OBP ${f3(bat.obp)}・SLG ${f3(bat.slg)}・OPS ${f3(bat.ops)}${bat.wrcPlus === null ? '' : `・wRC+ ${Math.round(bat.wrcPlus)}`}`)
    if (pit) lines.push(`投球：${pit.g} 場 ${pit.ipDisplay} 局，${pit.k} 三振、${pit.bb} 保送，ERA ${f2(pit.era)}・WHIP ${f2(pit.whip)}`)
    downloadPlayerImage({
      name: player.name, number: player.number, meta: playerMeta(),
      // (the 生涯 tab's headline covers every game, not the filter)
      period: tab === 'career' ? `所有比賽（生涯 ${history.games.length} 場）` : scopeText(filters, s.games), big: headline, lines,
      footer: career ? `${TEAM_NAME} 數據平台・生涯 = 所有比賽，不受篩選影響` : `${TEAM_NAME} 數據平台・wRC+ 以同期間全隊為 100・樣本少時僅供參考`,
    })
  }
  const playerMeta = () => (player ? [posLabel(player.primaryPos), player.bats && hand(player.bats)].filter(Boolean).join('・') : '')
  // 百分位圖: the bars of the tab being read
  const sharePercentile = (kind: PlayerTab) => {
    if (!player) return
    downloadPercentileImage({
      name: player.name, number: player.number, meta: playerMeta(), period: scopeText(filters, s.games),
      rows: kind === 'batting' ? batPct : pitPct, poolNote: kind === 'batting' ? batPoolNote : pitPoolNote,
      footer: `${TEAM_NAME} 數據平台・隊內百分位（PR）・樣本少的項目為灰色`,
    })
  }
  // 比較圖 of the two-player table (the grid has its own button)
  const shareCompare = (kind: PlayerTab) => downloadCompareImage({
    title: `${selected} vs ${compareList[0] ?? ''}・${kind === 'batting' ? '打擊' : '投球'}`,
    subtitle: `${scopeText(filters, s.games)}・${comparePoolNote(kind)}`,
    players: comparePlayers(kind).map((p) => ({ name: p.name, number: p.number, note: p.none ?? p.note })),
    rows: compareTableRows(kind), footer: `${TEAM_NAME} 數據平台・底色是隊內百分位（紅好藍差），白框＝這一列最佳`,
  })
  // on a phone the pictures open the share sheet, and the buttons say so (lib/savePicture)
  const reduced = usePrefersReducedMotion()
  const canShare = canSharePicture()
  const pictureIcon = canShare ? <Share2 /> : <Download />
  const pictureText = canShare ? '分享圖片' : '存成圖片'
  // 完成 in the picker: the comparison is a screen or more further down, so the page goes to it (ComparePicker calls it once its sheet is gone).
  // The names travel in the address and may reach the page a moment after that: then it goes as soon as the card is drawn.
  const toCompare = useRef(0)
  const showCompare = () => {
    const card = document.getElementById('p-compare')
    toCompare.current = card ? 0 : performance.now()
    card?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
  }
  useEffect(() => { if (toCompare.current && compareList.length) { if (performance.now() - toCompare.current < 3000) showCompare(); toCompare.current = 0 } })
  // a player without numbers in the filtered games: widen the period, or pick someone else
  const noDataActions = (
    <span className="inline-flex gap-2 flex-wrap justify-center">
      {activeFilterCount(filters) > 0 && <Button size="sm" variant="outline" onClick={() => setFilters({ ...DEFAULT_FILTERS })}>看全部期間</Button>}
      <Button size="sm" variant="ghost" onClick={() => { setOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>換球員</Button>
    </span>
  )
  // (nothing to divide by yet — only walks, no outs — is a dash, as in every table, never .000)
  const none = (v: number | null) => (v === null ? '—' : undefined)
  // a tile opens the team ranking of that stat with this player marked (?hl=), which its label says
  const rank = (path: string) => `${path}&hl=${encodeURIComponent(selected)}`
  // the three numbers on the 球員卡, for the tab being read
  const careerBat = history.batCareer.get(selected)
  const careerPit = history.pitCareer.get(selected)
  const careerSeasons = new Set([...(history.batSeasons.get(selected) ?? []), ...(history.pitSeasons.get(selected) ?? [])].map((x) => x.season)).size
  const headline = tab === 'career'
    ? (careerBat && careerBat.pa > 0 ? [{ label: '生涯 AVG', value: f3(careerBat.avg) }, { label: '生涯 OPS', value: f3(careerBat.ops) }, { label: '生涯安打', value: String(careerBat.h) }]
      : careerPit ? [{ label: '生涯 ERA', value: f2(careerPit.era) }, { label: '生涯局數', value: careerPit.ipDisplay }, { label: '生涯三振', value: String(careerPit.k) }] : [])
    : tab === 'pitching'
    ? (pit ? [{ label: 'ERA', value: f2(pit.era) }, { label: 'WHIP', value: f2(pit.whip) }, { label: '三振', value: String(pit.k) }] : [])
    : (bat ? [{ label: 'AVG', value: f3(bat.avg) }, { label: 'OPS', value: f3(bat.ops) }, { label: 'wRC+', value: bat.wrcPlus === null ? '—' : String(Math.round(bat.wrcPlus)) }] : [])

  // (both logs in the order box scores print them, so what a player looks for is on a phone's screen without a swipe)
  const pitchCols: Column<PitchLogRow>[] = [
    { key: 'date', header: '日期', format: (v) => shortDate(String(v)) },
    { key: 'opponent', header: '對手', className: 'font-medium', format: (v, r) => <span className="inline-flex items-center gap-1.5">{String(v)}{r.isDemo && <Badge variant="outline">示範</Badge>}</span> },
    { key: 'dec', header: '勝敗', format: (v) => (v ? <Badge variant={v === '敗' ? 'outline' : 'accent'}>{String(v)}</Badge> : '') }, { key: 'outs', header: 'IP', align: 'right', format: (_, r) => r.ip }, { key: 'h', header: 'H', align: 'right' }, { key: 'r', header: 'R', align: 'right' }, { key: 'er', header: 'ER', align: 'right' }, { key: 'bb', header: 'BB', align: 'right' }, { key: 'k', header: 'K', align: 'right' }, { key: 'bf', header: 'BF', align: 'right' }, { key: 'pc', header: '用球數', align: 'right' }, { key: 'era', header: 'ERA（累計）', align: 'right' },
  ]
  const logCols: Column<GameLogRow>[] = [
    { key: 'date', header: '日期', format: (v) => shortDate(String(v)) },
    { key: 'opponent', header: '對手', className: 'font-medium', format: (v, r) => <span className="inline-flex items-center gap-1.5">{String(v)}{r.isDemo && <Badge variant="outline">示範</Badge>}</span> },
    { key: 'ab', header: 'AB', align: 'right' }, { key: 'h', header: 'H', align: 'right' }, { key: 'rbi', header: 'RBI', align: 'right' }, { key: 'bb', header: 'BB', align: 'right' }, { key: 'so', header: 'SO', align: 'right' }, { key: 'h2', header: '2B', align: 'right' }, { key: 'h3', header: '3B', align: 'right' }, { key: 'hr', header: 'HR', align: 'right' }, { key: 'sb', header: 'SB', align: 'right' }, { key: 'pa', header: 'PA', align: 'right' }, { key: 'avg', header: '單場 AVG', align: 'right' },
  ]

  // switching players keeps the tab the reader is on
  // switching players keeps the comparison list (the new main player leaves it); `keep` puts the old one in his place
  const choose = (name: string, keep?: string) => {
    setSelected(name)
    writeLastPlayer(name)
    setParams((prev) => {
      const n = new URLSearchParams(tabParam ? { player: name, tab: tabParam } : { player: name })
      const list = prev.getAll('cmp').map((c) => (c === name && keep ? keep : c)).filter((c) => c !== name)
      for (const c of [...new Set(list)].slice(0, MAX_COMPARE)) n.append('cmp', c)
      return n
    }, { replace: true })
    setOpen(false)
  }
  const step = (d: number) => { const n = names[(index + d + names.length) % names.length]; if (n) choose(n) }
  const swipeBox = useRef<HTMLDivElement>(null)
  useSwipeStep(swipeBox, step, names.length > 1 && !open)
  // 報名名單 of the tournament picked in the 杯賽 filter, for the years the filtered games are in (every year when no game
  // matches yet). null = no filter or no list, and then the panel shows nothing extra.
  const registered = useMemo(() => {
    const ts = new Set(filters.tournament.map((x) => x.trim()).filter(Boolean))
    const t = [...ts].join('、')
    const lists = ts.size ? registrations.filter((r) => ts.has(r.tournament)) : []
    const seasons = new Set(s.games.map((g) => seasonOf(g.date)))
    const used = seasons.size ? lists.filter((r) => seasons.has(r.season)) : lists
    const names = new Set(used.flatMap((r) => r.players))
    return names.size ? { names, label: `${[...new Set(used.map((r) => r.season))].sort().join('・')} ${t}` } : null
  }, [filters.tournament, registrations, s.games])
  const onlyRegistered = rosterView === 'reg' && !!registered
  const pickerRows = useMemo<PickerRow[]>(() => roster.filter((p) => !onlyRegistered || registered!.names.has(p.name)).map((p) => {
    const b = byName.get(p.name), pl = pitchByName.get(p.name)
    return {
      name: p.name, number: p.number, pos: [p.primaryPos, p.secondaryPos],
      sub: `${posLabel(p.primaryPos)}${p.bats ? `・${hand(p.bats)}` : ''}${p.status && p.status !== '現役' ? `・${p.status}` : ''}`,
      stats: [b ? `AVG ${f3(b.avg)}` : pl ? '' : '無打席', ...(pl ? [`ERA ${f2(pl.era)}`] : [])].filter(Boolean),
      idle: !b && !pl, registered: !!registered?.names.has(p.name),
    }
  }), [roster, onlyRegistered, registered, byName, pitchByName])

  const pctToggle = <Tabs size="sm" aria-label="百分位的畫法" value={pctView} onChange={setPctView} items={[{ value: 'bars', label: '長條' }, { value: 'radar', label: '雷達' }]} />

  return (
    <>
      <PageHeader scoped title="球員" description={`${roster.length} 位球員。生涯不受篩選影響；百分位是隊內排名（PA ≥ ${PCT_POOL_MIN.bat} 的打者、面對 ${PCT_POOL_MIN.pit} 位以上打者的投手）。`} />
      <SectionNav items={[{ id: 'p-card', label: '球員' }, { id: 'p-numbers', label: '數據' }, { id: 'p-compare', label: '比較' }, { id: 'p-pct', label: '百分位' }, { id: 'p-trend', label: '走勢' }, { id: 'p-splits', label: '拆分' }, { id: 'p-log', label: '逐場' }]} />
      <DemoBanner />

      {/* 球員卡: the player as the page's main character (jersey number, name, the three numbers that matter, his
          看點), with the homepage hero's glow. The name is the switcher: tap it to pick someone else. */}
      {/* a phone: swipe the card sideways for the next / previous player (hooks/useSwipeStep) */}
      <div ref={swipeBox} className="min-w-0">
      <Card id="p-card" className="overflow-hidden relative" bodyClassName="p-0">
        {!photo && <PlayerBackdrop number={player?.number} />}
        {/* with photos they fill the whole card (滿版, 2026-12-05) and the words over them are set light */}
        <div className={cx('relative', photo && 'on-photo')}>
        {photo && player && <div className="absolute -inset-5"><PlayerPhotoPlanes photo={photo} number={player.number} playKey={player.name} text={cardWords} /></div>}
        <div className="relative">
        <div ref={cardWords} className={cx('relative px-5 md:px-7 pt-4 md:pt-6 flex flex-col gap-4 md:gap-5', lower ? 'pb-4 md:pb-5' : 'pb-4 md:pb-6', photo && 'sm:min-h-[340px] md:min-h-[400px] sm:justify-between')}>
          <div className="flex flex-col-reverse sm:flex-row sm:items-start gap-1 sm:gap-3">
            <button ref={nameBtn} type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="dialog" aria-controls="roster-panel"
              className={cx(photo && 'max-sm:mt-[220px]', 'group flex items-center gap-3.5 md:gap-5 min-w-0 flex-1 text-left rounded-[var(--radius-sm)] -ml-1.5 pl-1.5 pr-2 py-1.5 hover:bg-[color-mix(in_srgb,var(--surface-2)_70%,transparent)] cursor-pointer transition-colors motion-reduce:transition-none')}>
              {/* (the name and the badge carry the view-transition names 球員快看 hands over: lib/viewTransition) */}
              <span className="md:hidden flex" style={{ viewTransitionName: 'player-number' }}><PlateBadge size={56} className="figure">{player?.number ?? player?.name.slice(0, 1) ?? '–'}</PlateBadge></span>
              <span className="hidden md:flex" style={{ viewTransitionName: 'player-number' }}><PlateBadge size={76} className="figure">{player?.number ?? player?.name.slice(0, 1) ?? '–'}</PlateBadge></span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="font-display text-[28px] md:text-[40px] font-bold text-ink leading-tight tracking-[-0.01em] truncate" style={{ viewTransitionName: 'player-name' }}>{player?.name ?? '請選擇球員'}</span>
                  <ChevronDown aria-hidden className={cx('size-5 text-muted shrink-0 transition-transform motion-reduce:transition-none group-hover:text-ink', open && 'rotate-180')} />
                </span>
                <span className="block text-[13px] text-ink-2 truncate mt-0.5">{player ? [`${posLabel(player.primaryPos)}${player.secondaryPos ? ` / ${player.secondaryPos}` : ''}`, player.bats && hand(player.bats), player.status && player.status !== '現役' ? player.status : ''].filter(Boolean).join('・') : ''}</span>
                <span className="inline-flex items-center gap-1 mt-1.5 h-6 px-2 rounded-full bg-surface-2 text-[12px] font-medium text-ink-2 group-hover:bg-surface-3 group-hover:text-ink">換球員</span>
              </span>
            </button>
          </div>
          {player && (headline.length > 0 || bat || pit || fld) && (
            <div className={cx('flex flex-col gap-4', !photo && 'md:flex-row md:items-end md:justify-between')}>
              {headline.length > 0 && (
                <dl className="flex gap-6 md:gap-9">
                  {headline.map((h) => (
                    <div key={h.label} className="min-w-0">
                      <dt className="text-[11px] text-muted">{h.label}</dt>
                      <dd className="figure text-[32px] md:text-[44px] font-bold text-ink leading-none mt-1"><RollingNumber text={h.value} /></dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className={cx('flex gap-1.5 flex-wrap', !photo && 'md:justify-end')}>
                {bat && <Badge>打者 {bat.g} 場・{bat.pa} 打席</Badge>}
                {pit && <Badge>投手 {pit.ipDisplay} 局</Badge>}
                {fld && <Badge>守備 {fld.positions.join(' / ')}</Badge>}
              </div>
            </div>
          )}
        </div>
        </div>
        {lower && (
        <div className="relative px-5 md:px-7 pb-4 md:pb-6 flex flex-col gap-4 md:gap-5">
          {player && stories.length > 0 && (
            <>
              <div className="text-[12px] font-semibold text-ink-2 tracking-[0.08em] -mb-1">{player.name} 的看點</div>
              <StoryRow stories={stories} link={false} className="relative" />
            </>
          )}
          {/* the card's actions sit in its bottom-right corner (the user, 2026-12-05), beside 比較 */}
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
            {player && tab !== 'career' && <div className="min-w-[8rem] flex-1"><ComparePicker names={comparable(tab)} selected={compareList} main={selected} onChange={setCompareList} onDone={showCompare} max={MAX_COMPARE} roster={roster} /></div>}
            <div className="flex items-center justify-end gap-1 shrink-0 ml-auto -mr-2">
              {player && canPhoto && <Button variant="ghost" size="sm" icon={<ImagePlus />} onClick={() => setPhotoEdit(true)} title="放這位球員的背景照片和去背照片（只有管理者看得到這個按鈕）">照片</Button>}
              {player && <Button variant="ghost" size="sm" icon={<Smartphone />} onClick={() => setStory(true)} title="做一張成績圖，分享到 Instagram 限時動態（單場或本季）">限動</Button>}
              {player && (bat || pit) && <Button variant="ghost" size="sm" icon={pictureIcon} onClick={sharePlayer} aria-label={canShare ? '分享成績卡' : undefined} title={`${canShare ? '分享' : '下載'}這位球員的成績卡（PNG），標明期間與樣本`}>成績卡</Button>}
              <Button variant="ghost" aria-label="上一位" className="size-10 pointer-fine:size-9" icon={<ChevronLeft />} onClick={() => step(-1)} disabled={names.length < 2} />
              {index >= 0 && names.length > 1 && <span aria-label={`第 ${index + 1} 位，共 ${names.length} 位`} className="figure text-[12px] text-muted whitespace-nowrap -mx-0.5">{index + 1} / {names.length}</span>}
              <Button variant="ghost" aria-label="下一位" className="size-10 pointer-fine:size-9" icon={<ChevronRight />} onClick={() => step(1)} disabled={names.length < 2} />
            </div>
          </div>
        </div>
        )}
        </div>
        {/* 換球員: a dropdown under the name on a computer, a sheet from the bottom on a phone (components/ui/PlayerPicker) */}
        <PlayerPicker open={open} onClose={() => setOpen(false)} anchor={nameBtn} rows={pickerRows} selected={selected} onChoose={(n) => choose(n)} total={roster.length}
          emptyText={onlyRegistered ? '報名名單上的人都不在球員名單' : '沒有符合的球員'}
          toolbar={<>
            <RosterSortToggle />
            {registered && <>
              <Tabs size="sm" aria-label="名單範圍" value={rosterView} onChange={setRosterView} items={[{ value: 'all', label: '全部球員' }, { value: 'reg', label: '報名名單' }]} />
              <span className="text-xs text-muted">{registered.label} 報名 {registered.names.size} 人</span>
            </>}
          </>}
          footer={<>
            <Button size="sm" variant="ghost" icon={<ClipboardList />} onClick={() => { setShowRegs(true); setOpen(false) }} title="各杯賽每年的報名名單">報名名單</Button>
            {/* (saving the list writes every player on it: never from a copy the cloud has not answered for in this visit) */}
            {canEdit && (!cloud.configured || !!cloud.read) && <Button size="sm" variant="ghost" icon={<Pencil />} onClick={() => { setEditingRoster(true); setOpen(false) }}>編輯名單</Button>}
          </>} />
      </Card>
      </div>

      {editingRoster && (
        <Card title="編輯球員名單" subtitle="背號、姓名、守位、慣用手、狀態；儲存後全站更新">
          <Suspense fallback={<p className="text-[13px] text-muted">載入中…</p>}>
            <RosterEditor base={base} busy={cloud.pushing} onCancel={() => setEditingRoster(false)} onSave={async (c) => { await saveRoster(c); setEditingRoster(false) }} />
          </Suspense>
        </Card>
      )}
      {editingRoster && <CompletenessCard ds={base} />}
      {showRegs && (
        <Card title="報名名單" subtitle="每個杯賽每年一份；先發陣容與紀錄比賽選到那個杯賽的比賽時，只列出名單上的人" action={<Button variant="ghost" size="sm" icon={<X />} onClick={() => setShowRegs(false)}>關閉</Button>}>
          <RegistrationEditor registrations={registrations} roster={base.roster} games={base.games} supported={registrationsSupported} canEdit={canEdit && registrationsRead}
            focusTournament={filters.tournament.length === 1 ? filters.tournament[0] : undefined} onSave={saveRegistration} onDelete={deleteRegistration} />
        </Card>
      )}
      {!player ? (
        <Card><EmptyState title="請選擇球員" /></Card>
      ) : (
        <>
          {/* 打擊 and 投球 each get their own page of numbers */}
          <div className="flex items-center gap-3 flex-wrap">
            <Tabs aria-label="數據類別" value={tab} onChange={setTab} items={[{ value: 'batting', label: bat ? `打擊・${bat.pa} 打席` : '打擊' }, { value: 'pitching', label: pit ? `投球・${pit.ipDisplay} 局` : '投球' }, { value: 'career', label: careerSeasons ? `生涯・${careerSeasons} ${seasonHeader()}` : '生涯' }]} />
          </div>
          {tab === 'career' ? (
            <PlayerCareer h={history} name={selected} onPickSeason={(r) => {
              // the tab and the filter in one step (a separate setTab would be undone by the filter sync)
              const keep = new URLSearchParams(params); keep.set('tab', 'batting'); keep.set('player', selected)
              goWithFilters(null, r, { keep, replace: true })
            }} />
          ) : tab === 'batting' ? (
            !bat ? <Card><EmptyState compact title="目前篩選條件下沒有打席" description={pit ? '這位球員有投球紀錄：點上面的「投球」看' : undefined} action={noDataActions} /></Card> : (
              <>
            <FindingTiles id="p-highlights" title="數據重點" items={batFindings} />
            <Section id="p-numbers">
            <p className="text-[12px] text-muted -mb-1">{qualPA}</p>
            <StatGroup columns="grid-cols-2 md:grid-cols-4 xl:grid-cols-5">
              <StatTile label="打擊率 AVG" to={rank('/batting?sort=avg')} toLabel="全隊排行" value={bat.avg ?? 0} display={none(bat.avg)} format="decimal3" note={`${bat.h} H / ${bat.ab} AB`} />
              <StatTile label="上壘率 OBP" to={rank('/batting?sort=obp')} toLabel="全隊排行" value={bat.obp ?? 0} display={none(bat.obp)} format="decimal3" note={`${bat.bb} BB・${bat.hbp} HBP`} />
              <StatTile label="長打率 SLG" to={rank('/batting?sort=slg')} toLabel="全隊排行" value={bat.slg ?? 0} display={none(bat.slg)} format="decimal3" note={`${bat.h2} 2B・${bat.h3} 3B・${bat.hr} HR`} />
              <StatTile label="OPS" to={rank('/batting?sort=ops')} toLabel="全隊排行" value={bat.ops ?? 0} display={none(bat.ops)} format="decimal3" note={bat.opsPlus === null ? `${bat.pa} PA・${bat.rbi} RBI` : `OPS+ ${bat.opsPlus}・${bat.pa} PA`} />
              <StatTile label="wOBA" to={rank('/batting?view=advanced&sort=woba')} toLabel="全隊排行" value={bat.woba ?? 0} display={none(bat.woba)} format="decimal3" />
              <StatTile label="wRC+" to={rank('/batting?view=advanced&sort=wrcPlus')} toLabel="全隊排行" value={bat.wrcPlus ?? 0} display={bat.wrcPlus === null ? '—' : String(bat.wrcPlus)} note="隊平均 = 100" />
              <StatTile label="K% / BB%" to={rank('/batting?view=advanced&sort=kPct&dir=asc')} toLabel="全隊排行" value={(bat.kPct ?? 0) * 100} format="pct" display={`${pct0(bat.kPct)}/${pct0(bat.bbPct)}`} note={`${bat.so} K / ${bat.bb} BB`} />
              <StatTile label="得點圈 AVG" to={rank('/batting?view=advanced&sort=rispAvg')} toLabel="全隊排行" value={bat.rispAvg ?? 0} format="decimal3" display={f3(bat.rispAvg)} note={`${bat.rispH} / ${bat.rispAB} RISP AB`} />
              <StatTile label="Whiff% / Hard%" to={rank('/batting?view=process&sort=whiffPct&dir=asc')} toLabel="全隊排行" value={(bat.whiffPct ?? 0) * 100} format="pct" display={`${pct0(bat.whiffPct)}/${pct0(bat.hardPct)}`} note={`揮空 ${bat.whiffs}/${bat.swings} 揮・強勁 ${bat.hard}/${bat.bipQuality} 球（判讀）`} />
            </StatGroup>
            </Section>
          {(compare || multi) && <div id="p-compare" className="scroll-mt-28 min-w-0">
          {compare && cmpPlayer && (
            <Card title={`${player.name} vs ${cmpPlayer.name}`} subtitle="打擊・同一篩選範圍；強調色＝較佳" flush
              action={<><Button variant="ghost" size="sm" icon={pictureIcon} onClick={() => shareCompare('batting')}>{pictureText}</Button><Button variant="ghost" size="sm" icon={<X />} onClick={() => setCompare('')}>關閉比較</Button></>}>
              <CompareTable a={bat} b={cmpBat} pa={pit} pb={cmpPit} names={[player.name, cmpPlayer.name]} only="batting" />
            </Card>
          )}
          {multi && <CompareGrid kind="batting" players={comparePlayers('batting')} rows={compareTableRows('batting')} onPick={(n) => choose(n, selected)}
            scope={scopeText(filters, s.games)} poolNote={comparePoolNote('batting')} footer={`${TEAM_NAME} 數據平台・底色是隊內百分位（紅好藍差），白框＝這一列最佳`} />}
          </div>}
          <div id="p-pct" className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
            {bat && bat.pa < batFloor ? <Card title="隊內百分位"><EmptyState compact title={`樣本不足（${bat.pa} 打席）`} description={`滿 ${batFloor} 個打席後顯示`} /></Card> : pctView === 'bars' ? (
              <PercentileCard title="隊內百分位" rows={batPct} poolNote={batPoolNote} footnote={PCT_FOOTNOTE} toggle={pctToggle}
                action={<Button variant="ghost" size="sm" icon={pictureIcon} onClick={() => sharePercentile('batting')}>{pictureText}</Button>} />
            ) : <RadarCard title="隊內百分位" data={radar} reference={50}
              subtitle={`${compare ? `與 ${compare} 比較；` : multi ? '多人比較看下方表格；' : ''}越外圈越好，虛線 = 隊內中位（PR 50）；參照 ${pool.length} 位打者、${s.summary.games} 場`}
              action={<>{pctToggle}{!compare && (
                <Select size="sm" label="比較" aria-label="雷達圖比較對象" value={basis?.value ?? ''} onChange={(e) => setBasisPick(e.target.value as Basis)}
                  options={bases.map((b) => ({ value: b.value, label: b.line ? b.label : `${b.label}・${b.why}`, disabled: !b.line }))} />
              )}</>}
              series={compare ? [{ key: 'player', label: player.name }, { key: 'other', label: compare }] : basis ? [{ key: 'player', label: player.name }, { key: 'other', label: basis.short }] : [{ key: 'player', label: player.name }]}
              formatValue={(v) => `PR ${Math.round(v)}`} detail={(d, k) => String(d[k === 'player' ? 'playerDetail' : 'otherDetail'] ?? '')} />}
            <SprayFilterCard rows={splitBat} />
          </div>
          {trend.length > 1 && <LineChartCard id="p-trend" title="AVG / OPS 累積走勢" subtitle={trendBreaks ? '每季從頭累計，虛線是換季；點一下看那一場' : '賽季至今；點一下看那一場'} onPointClick={openGame} data={trend} breaks={trendBreaks} series={[{ key: 'AVG', label: 'AVG' }, { key: 'OPS', label: 'OPS' }]} formatValue={(v) => f3(v)} yWidth={52} />}
          <PaGridCard id="p-pas" games={paGames} cells={paCells} onGame={(id) => openGame({ id })} />
          {bat.pa >= batFloor && <Section id="p-splits">
          {bat.bip > 0 && <BattedBallTable kind="bat" rows={[{ name: player.name, line: bat }, { name: '全隊', line: s.team }]} />}
          <SplitsCard side="bat" only="hand" title="對左投・對右投" subtitle="打席不到 10 個的列變淡" rows={splitBat} who={player.name} perPlayer />
          <SplitsCard side="bat" rows={splitBat} who={player.name} perPlayer />
          </Section>}
          <Card id="p-log" title="逐場紀錄" flush>
            <DataTable columns={logCols} rows={gameLog} rowKey={(r) => r.id} onRowClick={openGame} dense maxHeight={360} emptyTitle="沒有逐場紀錄" />
          </Card>
              </>
            )
          ) : (
            !pit ? <Card><EmptyState compact title="目前篩選條件下沒有投球紀錄" description={bat ? '這位球員有打擊紀錄：點上面的「打擊」看' : undefined} action={noDataActions} /></Card> : (
              <>
            <FindingTiles id="p-highlights" title="數據重點" items={pitFindings} />
            <Section id="p-numbers">
            <p className="text-[12px] text-muted -mb-1">{qualIP}</p>
            <StatGroup>
              <StatTile label="防禦率 ERA" to={rank('/pitching?view=basic&sort=era&dir=asc')} toLabel="全隊排行" value={pit.era ?? 0} display={none(pit.era)} format="era" note={`${pit.ipDisplay} IP・${pit.w} 勝 ${pit.l} 敗${pit.sv ? `・${pit.sv} 救援` : ''}`} />
              <StatTile label="FIP" to={rank('/pitching?view=advanced&sort=fip&dir=asc')} toLabel="全隊排行" value={pit.fip ?? 0} display={none(pit.fip)} format="era" note="只看三振、保送、全壘打" />
              <StatTile label="WHIP" to={rank('/pitching?view=basic&sort=whip&dir=asc')} toLabel="全隊排行" value={pit.whip ?? 0} display={none(pit.whip)} format="ratio" note={`${pit.h} H + ${pit.bb} BB`} />
              <StatTile label="K / BB" to={rank('/pitching?view=advanced&sort=kbb')} toLabel="全隊排行" value={pit.k} display={`${pit.k} / ${pit.bb}`} note={`K/7 ${f2(pit.k7)}・K/9 ${f2(pit.k9)}・BB/9 ${f2(pit.bb9)}`} />
              <StatTile label="K% / BB%" to={rank('/pitching?view=advanced&sort=kPct')} toLabel="全隊排行" value={(pit.kPct ?? 0) * 100} format="pct" display={`${pct0(pit.kPct)}/${pct0(pit.bbPct)}`} note={`面對 ${pit.bf} 位打者`} />
              <StatTile label="被打擊率" to={rank('/pitching?view=advanced&sort=oppAvg&dir=asc')} toLabel="全隊排行" value={pit.oppAvg ?? 0} format="decimal3" display={f3(pit.oppAvg)} note={`${pit.h} H / ${pit.ab} AB・${pit.hr} HR`} />
              <StatTile label="好球率 / 首球好球" to={rank('/pitching?view=process&sort=strikePct')} toLabel="全隊排行" value={(pit.strikePct ?? 0) * 100} format="pct" display={`${pct0(pit.strikePct)}/${pct0(pit.fStrikePct)}`} note={`${pit.pc} 球・每局 ${pit.pPerIP === null ? '—' : pit.pPerIP.toFixed(1)} 球`} />
              <StatTile label="Whiff% / CSW%" to={rank('/pitching?view=process&sort=cswPct')} toLabel="全隊排行" value={(pit.cswPct ?? 0) * 100} format="pct" display={`${pct0(pit.whiffPct)}/${pct0(pit.cswPct)}`} note="揮空率 / 好球＋揮空占比" />
              <StatTile label="繼承失分" to={rank('/pitching?view=advanced&sort=irsPct&dir=asc')} toLabel="全隊排行" value={pit.irs} display={pit.ir ? `${pit.irs}/${pit.ir}` : '—'} note={`IRS% ${pct0(pit.irsPct)}・救援 ${pit.g - pit.gs} 場`} />
              <StatTile label="救援失敗" to={rank('/pitching?view=advanced&sort=bs')} toLabel="全隊排行" value={pit.bs} display={String(pit.bs)} note={`救援 ${pit.sv}・中繼 ${pit.hld}`} />
              <StatTile label="三上三下" to={rank('/pitching?view=process&sort=inn123')} toLabel="全隊排行" value={pit.inn123} display={String(pit.inn123)} note={`13 球內 ${pit.inn13}/${pit.pitchInn} 局`} />
              <StatTile label="首打出局" to={rank('/pitching?view=process&sort=leadoffOutPct')} toLabel="全隊排行" value={(pit.leadoffOutPct ?? 0) * 100} display={pct0(pit.leadoffOutPct)} note={`${pit.leadoffOuts}/${pit.leadoffBf}・滾飛比 ${f2(pit.goAo)}`} />
            </StatGroup>
            </Section>
          {pit.bip > 0 && <BattedBallTable kind="pit" rows={[{ name: player.name, line: pit }, { name: '全隊投手', line: s.teamPitch }]} />}
          {(compare || multi) && <div id="p-compare" className="scroll-mt-28 min-w-0">
          {compare && cmpPlayer && (
            <Card title={`${player.name} vs ${cmpPlayer.name}`} subtitle="投球・同一篩選範圍；深色＝較佳" flush
              action={<><Button variant="ghost" size="sm" icon={pictureIcon} onClick={() => shareCompare('pitching')}>{pictureText}</Button><Button variant="ghost" size="sm" icon={<X />} onClick={() => setCompare('')}>關閉比較</Button></>}>
              <CompareTable a={bat} b={cmpBat} pa={pit} pb={cmpPit} names={[player.name, cmpPlayer.name]} only="pitching" />
            </Card>
          )}
          {multi && <CompareGrid kind="pitching" players={comparePlayers('pitching')} rows={compareTableRows('pitching')} onPick={(n) => choose(n, selected)}
            scope={scopeText(filters, s.games)} poolNote={comparePoolNote('pitching')} footer={`${TEAM_NAME} 數據平台・底色是隊內百分位（紅好藍差），白框＝這一列最佳`} />}
          </div>}
          <div id="p-pct" className="scroll-mt-28 grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
            {pit.bf < pitFloor ? <Card title="隊內百分位"><EmptyState compact title={`樣本不足（面對 ${pit.bf} 名打者）`} description={`面對滿 ${pitFloor} 名打者後顯示`} /></Card> : <PercentileCard title="隊內百分位" rows={pitPct} poolNote={pitPoolNote} footnote={PCT_FOOTNOTE}
              action={<Button variant="ghost" size="sm" icon={pictureIcon} onClick={() => sharePercentile('pitching')}>{pictureText}</Button>} />}
            <SprayChart title="被擊球落點" subtitle="面對的打者打到哪裡" counts={pitchSpray.all} secondary={pitchSpray.hits} />
          </div>
          <Section id="p-trend">
          {pitchTrend.length > 1 ? <LineChartCard title="ERA / WHIP 累積走勢" subtitle={pitchTrendBreaks ? '每季從頭累計，虛線是換季；點一下看那一場' : '賽季至今；點一下看那一場'} onPointClick={openGame} data={pitchTrend} breaks={pitchTrendBreaks} series={[{ key: 'ERA', label: 'ERA' }, { key: 'WHIP', label: 'WHIP' }]} formatValue={(v) => f2(v)} yWidth={44} />
            : <Card title="ERA / WHIP 累積走勢"><EmptyState compact title="投第二場之後會出現走勢" /></Card>}
          {speed && <SpeedCard summary={speed} games={speedGames} onGame={openGame} />}
          </Section>
          {pit.bf >= pitFloor && <Section id="p-splits">
          <SplitsCard side="pit" only="bats" title="對左打・對右打" subtitle="被打擊率、被OPS 越低越好；打席不到 10 個的列變淡" rows={splitPit} who={player.name} />
          <SplitsCard side="pit" rows={splitPit} who={player.name} title="情境拆分（面對的打者）" />
          </Section>}
          <Card id="p-log" title="逐場投球" subtitle="點一列看那一場" flush>
            <DataTable columns={pitchCols} rows={pitchLog} rowKey={(r) => r.id} onRowClick={openGame} dense maxHeight={360} emptyTitle="沒有逐場紀錄" />
          </Card>
              </>
            )
          )}
        </>
      )}
      {player && <StoryDialog open={story} onClose={() => setStory(false)} player={player.name} />}
      {player && canPhoto && photoEdit && <PlayerPhotoDialog open onClose={() => setPhotoEdit(false)} player={player.name} number={player.number} />}
    </>
  )
}

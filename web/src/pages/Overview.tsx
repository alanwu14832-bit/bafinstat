import { useMemo, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePageFilters } from '../hooks/usePageFilters'
import { useOpenGame } from '../hooks/useOpenGame'
import { Button } from '../components/ui/Button'
import { NoGames } from '../components/ui/NoGames'
import { DemoBanner } from '../components/ui/DemoBanner'
import { LineChartCard } from '../components/charts/lazy'
import { GameDiffCard } from '../components/charts/GameDiffCard'
import { InningTotalsCard } from '../components/charts/InningTotalsCard'
import { RunningDiffCard } from '../components/charts/RunningDiffCard'
import { VersusCard, type VersusRow } from '../components/charts/VersusCard'
import { Cols } from '../components/layout/Cols'
import { oppSlg } from '../components/ui/AverageLead'
import { TopBattersCard, TopPitchersCard } from '../components/ui/MostUsed'
import { PeopleTiles } from '../components/ui/PeopleTiles'
import { useStats } from '../hooks/useStats'
import { finishedSummaries, teamBatting } from '../data/stats'
import { seasonPeople } from '../data/people'
import { inningTotals, nextGame, tally } from '../data/seasonBoard'
import { f3 } from '../lib/fmt'
import { TEAM_NAME } from '../data/seed'
import { useDataStore } from '../store/data'
import { SeasonHero, SeasonHeroWaiting } from '../components/ui/SeasonHero'
import { NoData, SlowNote } from '../components/layout/PageData'
import { useArrival } from '../hooks/useArrival'
import { useAccess } from '../hooks/useAccess'
import { MembersTeaser } from '../components/layout/Gate'
import { cx } from '../lib/format'
import { localDate, monthDay } from '../lib/dates'
import { GameCard, gameStar } from '../components/ui/GameCard'
import { TEAM } from '../config/team'
import { teamSeasons } from '../data/history'
import { seasonNote } from '../data/seasons'
import { TeamSeasonsTable } from '../components/ui/TeamSeasonsTable'
import { pointDate, seasonBreaks, spansSeasons, trendWindow } from '../data/timeScale'
import { DEFAULT_FILTERS } from '../data/types'
import { FilterChips, scopeText } from '../components/layout/FilterChips'
import { Reveal } from '../components/motion/Reveal'

export { resultBadge } from '../components/ui/ResultBadge'

/** 總覽: the opening stands at once (it needs no data); the numbers come with the first answer (hooks/useArrival). */
export function OverviewPage() {
  const at = useArrival()
  if (at === 'failed') return <NoData />
  if (at === 'waiting') return <><SeasonHeroWaiting title={TEAM.org} /><SlowNote /></>
  return <Overview />
}

/**
 * 總覽 (2026-12-24, the art direction): the record over the team's photo with the season as one line score under it, the four people the
 * games are about, us and them, and who has batted and thrown the most. One fact, one place: what the board says (the last game, the
 * next one, runs a game) is said nowhere below it.
 */
function Overview() {
  const s = useStats()
  const openGame = useOpenGame()
  const navigate = useNavigate()
  const { summary, team, teamPitch, summaries, params } = s
  const filters = usePageFilters()
  const setFilters = useDataStore((st) => st.setFilters)
  // 一般人 see the season and the recent games; the full numbers are for the team's accounts (球員 and up)
  const { level } = useAccess()
  const next = useMemo(() => nextGame(s.dataset.games, filters, localDate()), [s.dataset.games, filters])
  const people = useMemo(() => seasonPeople({ dataset: s.dataset, summaries, batting: s.batting, pitching: s.pitching, params }), [s.dataset, summaries, s.batting, s.pitching, params])
  const numbers = useMemo(() => new Map(s.dataset.roster.map((p) => [p.name, p.number])), [s.dataset.roster])
  // everything about runs counts the finished games, like the record and the board
  const done = useMemo(() => finishedSummaries(summaries), [summaries])
  const innings = useMemo(() => inningTotals(done, TEAM.innings), [done])
  const versus = useMemo<VersusRow[]>(() => {
    const all = tally(done), sum = (f: (g: (typeof summaries)[number]) => number) => summaries.reduce((a, g) => a + f(g), 0)
    const each = (v: number) => (all.games ? v / all.games : null), f1 = (v: number) => v.toFixed(1)
    return [
      { label: '打擊率', us: team.avg, opp: teamPitch.oppAvg, format: f3 },
      { label: '上壘率', us: team.obp, opp: teamPitch.oppObp, format: f3 },
      { label: '長打率', us: team.slg, opp: oppSlg(teamPitch), format: f3 },
      { label: '每場得分', us: each(all.us), opp: each(all.opp), format: f1 },
      { label: '盜壘', us: team.sb, opp: teamPitch.sba, format: String },
      { label: '失誤', us: sum((g) => g.errorsUs), opp: sum((g) => g.errorsOpp), format: String },
    ]
  }, [done, summaries, team, teamPitch])
  // 長時間軸 (2026-12-04): across seasons the dates carry their year, the trend line takes 10 games and each season gets a divider
  const multi = useMemo(() => spansSeasons(summaries.map((g) => g.game.date)), [summaries])
  const win = trendWindow(multi)
  const opsTrend = useMemo(() => summaries.map((_, i) => {
    const window = summaries.slice(Math.max(0, i - win + 1), i + 1).map((g) => g.game.id)
    const t = teamBatting(s.dataset, s.batting.filter((p) => window.includes(p.gameId)))
    return { id: summaries[i].game.id, name: multi ? pointDate(summaries[i].game.date, true) : monthDay(summaries[i].game.date), ops: Number((t.ops ?? 0).toFixed(3)), obp: Number((t.obp ?? 0).toFixed(3)) }
  }), [summaries, s.batting, s.dataset, win, multi])
  const opsBreaks = useMemo(() => (multi ? seasonBreaks(summaries.map((g) => ({ date: g.game.date, name: pointDate(g.game.date, true) }))) : undefined), [summaries, multi])
  // (the seasons' names stand at the top of that chart: room for them over the line)
  const opsRoom = useMemo<[number, number] | undefined>(() => (multi ? [0, Number((Math.ceil((Math.max(...opsTrend.map((p) => p.ops)) + 0.2) / 0.4) * 0.4).toFixed(1))] : undefined), [multi, opsTrend])
  const diffGames = useMemo(() => done.map((g) => ({ id: g.game.id, date: g.game.date, opponent: g.game.opponent, us: g.runsUs, opp: g.runsOpp, result: g.result })), [done])
  // 逐季戰績: the filtered games, one row per season
  const seasonRows = useMemo(() => (multi ? teamSeasons(summaries, s.batting, s.pitching, s.dataset, params) : []), [multi, summaries, s.batting, s.pitching, s.dataset, params])
  if (summaries.length === 0) return <NoGames title="總覽" />

  const title = filters.tournament.length ? `${TEAM.org}・${filters.tournament.join('、')}` : TEAM.org
  const opening = (links: boolean): ReactNode => (
    <>
      <SeasonHero summary={summary} summaries={summaries} next={next} title={title} />
      <FilterChips />
      <DemoBanner />
      <PeopleTiles people={people} numberOf={(name) => numbers.get(name)} links={links} />
    </>
  )
  // The player pages are closed to this reader, so the four people are no links; his way on is the games
  if (level < 1) return (
    <>
      {opening(false)}
      <section aria-label="近期比賽" className="flex flex-col gap-3 min-w-0">
        <div className="flex items-end justify-between gap-3 px-1 pt-3">
          <h2 className="text-[28px] text-ink leading-[1.35]">近期比賽</h2>
          <Button variant="ghost" size="sm" to="/games?view=results" aria-label="近期比賽：全部比賽">全部比賽 →</Button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[var(--page-gap)]">
          {[...summaries].reverse().slice(0, 4).map((g, i) => (
            <Reveal key={g.game.id} x={28} y={0} delay={0.07 * i} className={cx('min-w-0 flex', i === 3 && 'hidden sm:flex')}>
              <GameCard s={g} teamName={TEAM_NAME} star={gameStar(s.dataset, g.game.id)} onOpen={() => openGame({ id: g.game.id })} className="w-full" />
            </Reveal>
          ))}
        </div>
      </section>
      <MembersTeaser />
    </>
  )

  const openPlayer = (tab: 'batting' | 'pitching') => (name: string) => navigate(`/players?player=${encodeURIComponent(name)}&tab=${tab}`)
  const pair = '@2xl:grid-cols-2 @5xl:grid-cols-[626fr_522fr] print:break-inside-avoid'
  return (
    <>
      {opening(true)}
      <Cols className={pair}>
        <VersusCard rows={versus} oppName={filters.opponent.length === 1 ? filters.opponent[0] : '對手'} />
        {done.length > 0 && <InningTotalsCard innings={innings} />}
      </Cols>
      <Cols className={pair}>
        <TopBattersCard batters={s.batters} team={team} onOpen={openPlayer('batting')} />
        <div className="flex flex-col gap-[var(--page-gap)]">
          <TopPitchersCard pitchers={s.pitchers} inningsPerGame={params.inningsPerGame} onOpen={openPlayer('pitching')} className={done.length < 2 ? 'flex-1' : undefined} />
          <RunningDiffCard games={diffGames} onPick={(g) => openGame({ id: g.id })} className="flex-1" />
        </div>
      </Cols>
      {summaries.length > 1 && <LineChartCard wipe className="print:break-inside-avoid" title="OPS / OBP 走勢" subtitle={summaries.length >= win ? `近 ${win} 場滾動平均${multi ? '（跨季時用 10 場，虛線是換季）' : ''}` : `目前 ${summaries.length} 場，為累計平均（滿 ${win} 場後改為近 ${win} 場滾動）`} onPointClick={openGame} data={opsTrend} breaks={opsBreaks} series={[{ key: 'ops', label: 'OPS', color: 'var(--ours)' }, { key: 'obp', label: 'OBP', color: 'var(--ink)' }]} formatValue={(v) => f3(v)} yWidth={52} yDomain={opsRoom} />}
      {multi && (
        <>
          <GameDiffCard games={diffGames} onPick={(g) => openGame({ id: g.id })} onMonth={(from, to) => setFilters({ from, to })} title="逐場得失分" className="print:break-inside-avoid" />
          <TeamSeasonsTable title="逐季戰績" subtitle={`依上方篩選；勝率 = 勝 ÷（勝＋敗）${seasonNote() ? `；${seasonNote()}` : ''}。點一列把篩選設成那一季`} rows={seasonRows}
            total={{ avg: team.avg, ops: team.ops, era: teamPitch.era }}
            onPick={(r) => { if (r.from) setFilters({ ...DEFAULT_FILTERS, from: r.from, to: r.to }) }}
            action={<Button variant="ghost" size="sm" to="/recordbook?view=team">紀錄簿 →</Button>}
            csvMeta={[`${TEAM_NAME} 逐季戰績`, scopeText(filters, s.games), `來源：${window.location.href}`]} />
        </>
      )}
    </>
  )
}

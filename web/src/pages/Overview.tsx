import { useMemo } from 'react'
import { usePageFilters } from '../hooks/usePageFilters'
import { useOpenGame } from '../hooks/useOpenGame'
import { StatGroup, StatTile } from '../components/ui/StatTile'
import { Button } from '../components/ui/Button'
import { NoGames } from '../components/ui/NoGames'
import { DemoBanner } from '../components/ui/DemoBanner'
import { BarChartCard } from '../components/charts/lazy'
import { AreaChartCard } from '../components/charts/lazy'
import { LineChartCard } from '../components/charts/lazy'
import { GameDiffCard } from '../components/charts/GameDiffCard'
import { VersusCard, type VersusRow } from '../components/charts/VersusCard'
import { overviewFindings } from '../data/findings'
import { SprayChart } from '../components/charts/SprayChart'
import { useStats } from '../hooks/useStats'
import { sprayCounts, teamBatting, finishedSummaries } from '../data/stats'
import { f2, f3, pct, pct0, signedInt } from '../lib/fmt'
import { TEAM_NAME } from '../data/seed'
import { useDataStore } from '../store/data'
import { SeasonHero, SeasonHeroWaiting } from '../components/ui/SeasonHero'
import { NoData, SlowNote } from '../components/layout/PageData'
import { useArrival } from '../hooks/useArrival'
import { useAccess } from '../hooks/useAccess'
import { MembersTeaser } from '../components/layout/Gate'
import { cx } from '../lib/format'
import { localDate } from '../lib/dates'
import { GameCard, gameStar } from '../components/ui/GameCard'
import { teamStories, type Story } from '../data/stories'
import { scheduledGames } from '../data/schedule'
import { TEAM } from '../config/team'
import { useHistory } from '../hooks/useHistory'
import { teamSeasons } from '../data/history'
import { seasonNote } from '../data/seasons'
import { TeamSeasonsTable } from '../components/ui/TeamSeasonsTable'
import { pointDate, seasonBreaks, spansSeasons, trendWindow } from '../data/timeScale'
import { DEFAULT_FILTERS } from '../data/types'
import { FilterChips, scopeText } from '../components/layout/FilterChips'
import { Reveal } from '../components/motion/Reveal'

export { resultBadge } from '../components/ui/ResultBadge'

/**
 * The head of one stretch of 總覽 (打擊, 投球與守備, 走勢…): more air above it than below, so the page reads as a few
 * stretches instead of one long run of cards; `lead` is the stretch in one line of real numbers.
 */
function SummaryHead({ title, lead, to, toLabel = '完整數據 →' }: { title: string; lead?: string; to?: string; toLabel?: string }) {
  return (
    <Reveal className="flex items-end justify-between gap-3 px-1 -mb-2 mt-3 md:mt-7">
      <div className="min-w-0">
        <h2 className="text-[20px] md:text-[24px] text-ink leading-tight tracking-[-0.01em]">{title}</h2>
        {lead && <p className="text-[13px] text-muted mt-1 tnum">{lead}</p>}
      </div>
      {to && <Button variant="ghost" size="sm" to={to} aria-label={`${title}：${toLabel.replace(' →', '')}`}>{toLabel}</Button>}
    </Reveal>
  )
}

/** 總覽: the opening stands at once (it needs no data); the numbers come with the first answer (hooks/useArrival). */
export function OverviewPage() {
  const at = useArrival()
  if (at === 'failed') return <NoData />
  if (at === 'waiting') return <><SeasonHeroWaiting title={TEAM.org} /><SlowNote /></>
  return <Overview />
}

function Overview() {
  const s = useStats()
  const openGame = useOpenGame()
  const { summary, team, teamPitch, summaries } = s
  const pageFilters = usePageFilters()
  const opponentFilter = pageFilters.opponent
  const tournamentFilter = pageFilters.tournament
  const params = s.params
  const history = useHistory()
  // 本季看點 is the page's one row of highlights (2026-12-06): the 近 5 場 story is left to the win/loss squares above it
  const stories = useMemo(() => teamStories({ dataset: s.dataset, summaries, batting: s.batting, pitching: s.pitching, params, history }, 5).filter((x) => x.id !== 'last5').slice(0, 4), [s.dataset, summaries, s.batting, s.pitching, params, history])
  // 逐季戰績: the filtered games, one row per season
  const seasonRows = useMemo(() => teamSeasons(summaries, s.batting, s.pitching, s.dataset, params), [summaries, s.batting, s.pitching, s.dataset, params])
  const setFilters = useDataStore((st) => st.setFilters)
  const filters = pageFilters
  const next = useMemo(() => { const today = localDate(); return scheduledGames(s.dataset.games).find((g) => g.date >= today) }, [s.dataset.games])
  // 一般人 see the season and the recent games; the full numbers are for the team's accounts (球員 and up)
  const { level } = useAccess()
  // When the filter narrows to one opponent, name it; otherwise each game names its own opponent.
  const oppLabel = opponentFilter.length === 1 ? opponentFilter[0] : '對手'
  const heroTitle = tournamentFilter.length ? `${TEAM.org}・${tournamentFilter.join('、')}` : TEAM.org

  const diffGames = useMemo(() => summaries.map((g) => ({ id: g.game.id, date: g.game.date, opponent: g.game.opponent, us: g.runsUs, opp: g.runsOpp, result: g.result })), [summaries])
  // 長時間軸 (2026-12-04): across seasons the dates carry their year, the trend line takes 10 games and each season gets a divider
  const multi = useMemo(() => spansSeasons(summaries.map((g) => g.game.date)), [summaries])
  const win = trendWindow(multi)
  const cumulative = useMemo(() => {
    let acc = 0
    return summaries.map((g) => ({ id: g.game.id, name: pointDate(g.game.date, multi), diff: (acc += g.runsUs - g.runsOpp) }))
  }, [summaries, multi])
  const opsTrend = useMemo(() => summaries.map((_, i) => {
    const window = summaries.slice(Math.max(0, i - win + 1), i + 1).map((g) => g.game.id)
    const t = teamBatting(s.dataset, s.batting.filter((p) => window.includes(p.gameId)))
    return { id: summaries[i].game.id, name: pointDate(summaries[i].game.date, multi), ops: Number((t.ops ?? 0).toFixed(3)), obp: Number((t.obp ?? 0).toFixed(3)) }
  }), [summaries, s.batting, s.dataset, win, multi])
  const opsBreaks = useMemo(() => (multi ? seasonBreaks(summaries.map((g) => ({ date: g.game.date, name: pointDate(g.game.date, true) }))) : undefined), [summaries, multi])
  // the team's regulation innings (7 for a 7-inning team), plus any extra inning that was played (2026-11-27 audit: a 7-inning
  // team's chart ran 1–9)
  const innings = useMemo(() => {
    const played = summary.runsByInningUs.reduce((n, v, i) => (v || summary.runsByInningOpp[i] ? i + 1 : n), 0)
    const n = Math.min(9, Math.max(TEAM.innings, played))
    return summary.runsByInningUs.map((v, i) => ({ name: `${i + 1}`, us: v, opp: summary.runsByInningOpp[i] ?? 0 })).filter((_, i) => i < n)
  }, [summary])
  const spray = useMemo(() => sprayCounts(s.batting), [s.batting])
  // defense: amateur games turn on errors more than anything else
  const errors = useMemo(() => {
    const total = summaries.reduce((a, g) => a + g.errorsUs, 0)
    const po = s.fielders.reduce((a, f) => a + f.po + f.a, 0)
    return { total, chances: po + total, perGame: summaries.length ? total / summaries.length : 0, fpct: po + total > 0 ? po / (po + total) : null }
  }, [summaries, s.fielders])
  const recentGames = useMemo(() => [...summaries].reverse().slice(0, 4), [summaries])
  // 我隊和對手 (數據呈現改版 A, 2026-12-02). 本季重點 was folded into 本季看點 (2026-12-06, the user's pick: one fact, one place):
  // its 近況 is the squares, its 每場得分 the tile below; the inning we score most in is the one fact nothing else
  // on the page says, so it joins the row when there is room
  const highlights = useMemo<Story[]>(() => {
    const inning = overviewFindings({ summaries, summary, teamPitch, errors: errors.total }).find((f) => f.tag === '局數')
    // the squares and the 最近一場 pill above already give the last game: the streak card says what the streak's games add up to
    const done = finishedSummaries(summaries)
    const row = stories.map((x) => {
      const n = Number(x.figure)
      if (x.id !== 'streak' || !(n >= 2) || done.length < n) return x
      const run = done.slice(-n)
      return { ...x, text: `${n} 場 ${run.reduce((a, g) => a + g.runsUs, 0)} 得・${run.reduce((a, g) => a + g.runsOpp, 0)} 失` }
    })
    return inning && row.length < 4 ? [...row, { id: 'inning', kicker: '得分最多的局', figure: inning.figure, tone: 'neutral', text: inning.facts.map((x) => x.t).join('') }] : row
  }, [stories, summaries, summary, teamPitch, errors.total])
  const versus = useMemo<VersusRow[]>(() => {
    const n = summaries.length, errOpp = summaries.reduce((a, g) => a + g.errorsOpp, 0)
    const f1 = (v: number) => v.toFixed(1)
    return [
      { label: '每場得分', us: summary.runsPerGame, opp: summary.runsAllowedPerGame, format: f1 },
      { label: '打擊率', us: team.avg, opp: teamPitch.oppAvg, format: (v) => f3(v) },
      { label: '上壘率', us: team.obp, opp: teamPitch.oppObp, format: (v) => f3(v) },
      { label: '保送率', us: team.bbPct, opp: teamPitch.bbPct, format: (v) => pct0(v) },
      { label: '每場失誤', us: n ? errors.total / n : null, opp: n ? errOpp / n : null, format: f1, low: true },
    ]
  }, [summaries, summary, team, teamPitch, errors.total])
  if (summaries.length === 0) {
    return <NoGames title="總覽" />
  }

  // 近期比賽: the newest games as the same scoreboard cards as the 比賽 page (three on a phone, four elsewhere)
  const recent = (wide: boolean) => (
    <section aria-label="近期比賽" className={cx('flex flex-col gap-3 min-w-0', !wide && 'xl:col-span-3')}>
      <div className="flex items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <h3 className="text-[16px] text-ink leading-6">近期比賽</h3>
        </div>
        <Button variant="ghost" size="sm" to="/games?view=results" aria-label="近期比賽：全部比賽">全部比賽 →</Button>
      </div>
      <div className={cx('grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-5', wide && 'xl:grid-cols-4')}>
        {recentGames.map((g, i) => (
          <Reveal key={g.game.id} x={28} y={0} delay={0.07 * i} className={cx('min-w-0 flex', i === 3 && 'hidden sm:flex')}>
            <GameCard s={g} teamName={TEAM_NAME} star={gameStar(s.dataset, g.game.id)} onOpen={() => openGame({ id: g.game.id })} className="w-full" />
          </Reveal>
        ))}
      </div>
    </section>
  )
  if (level < 1) return (
    <>
      {/* the opening carries the page's title (the team's name); what the numbers cover and the active filters follow it.
          The player pages are closed to this reader, so the story cards are no links */}
      <SeasonHero summary={summary} summaries={summaries} stories={highlights} next={next} title={heroTitle} links={false} />
      <FilterChips />
      <DemoBanner />
      {recent(true)}
      <MembersTeaser />
    </>
  )

  return (
    <>
      <SeasonHero summary={summary} summaries={summaries} stories={highlights} next={next} title={heroTitle} />
      <FilterChips />
      <DemoBanner />
      {/* the team's numbers in two labelled groups (打擊 / 投球與守備), each with a way into the full tables */}
      <SummaryHead title="打擊摘要" lead={`${summary.rs} 分・${team.h} 支安打・${team.bb} 次保送`} to="/batting" />
      <StatGroup columns="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <StatTile count label="每場得失分" to="/games?view=results" value={summary.runsPerGame ?? 0} display={`${f2(summary.runsPerGame)}/${f2(summary.runsAllowedPerGame)}`} note={`${summary.rs} 得・${summary.ra} 失`} />
        <StatTile count label="團隊打擊率" to="/batting?view=basic&sort=avg" value={team.avg ?? 0} format="decimal3" note={`${team.h} H / ${team.ab} AB`} />
        <StatTile count label="團隊 OPS" to="/batting?view=basic&sort=ops" value={team.ops ?? 0} format="decimal3" note={`OBP ${f3(team.obp)}・SLG ${f3(team.slg)}`} />
        <StatTile count label="得點圈 AVG" to="/batting?view=advanced&sort=rispAvg" value={team.rispAvg ?? 0} format="decimal3" display={f3(team.rispAvg)} note={team.rispAB ? `${team.rispH} H / ${team.rispAB} AB` : '需有「壘上(前)」資料'} />
        <StatTile count label="BB% / K%" to="/batting?view=advanced&sort=bbPct" value={team.bbPct ?? 0} display={`${pct0(team.bbPct)}/${pct0(team.kPct)}`} note={`${team.bb} BB・${team.so} K`} />
        <StatTile count label="盜壘" to="/batting?view=basic&sort=sb" value={team.sb} note={team.sb + team.cs > 0 ? `成功率 ${pct(team.sbPct)}・失敗 ${team.cs}` : '還沒有盜壘'} />
      </StatGroup>
      <SummaryHead title="投球與守備摘要" lead={`${summary.ra} 失分・${teamPitch.k} 次三振・${errors.total} 次失誤`} to="/pitching" />
      <StatGroup columns="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <StatTile count label="團隊防禦率" to="/pitching?view=basic&sort=era&dir=asc" value={teamPitch.era ?? 0} format="era" note={`失分 ${summary.ra}・自責 ${teamPitch.er}`} />
        <StatTile count label="團隊 WHIP" to="/pitching?view=basic&sort=whip&dir=asc" value={teamPitch.whip ?? 0} format="ratio" />
        <StatTile count label="團隊 K / BB" to="/pitching?view=advanced&sort=kbb" value={teamPitch.kbb ?? 0} format="ratio" note={`${teamPitch.k} K / ${teamPitch.bb} BB`} />
        <StatTile count label="BB/9" to="/pitching?view=advanced&sort=bb9&dir=asc" value={teamPitch.bb9 ?? 0} format="ratio" display={f2(teamPitch.bb9)} note="每九局保送" />
        <StatTile count label="守備率" to="/fielding" value={errors.fpct ?? 0} display={f3(errors.fpct)} note={`${errors.total} 次失誤／${errors.chances} 次機會・每場 ${f2(errors.perGame)} 失誤`} />
        <StatTile count label="K/9" to="/pitching?view=advanced&sort=k9" value={teamPitch.k9 ?? 0} format="ratio" display={f2(teamPitch.k9)} note="每九局三振" />
      </StatGroup>
      <SummaryHead title="球季走勢" lead={`${summaries.length} 場`} to="/games?view=results" toLabel="全部比賽 →" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5">
        <GameDiffCard className="lg:col-span-2" games={diffGames} onPick={(g) => openGame({ id: g.id })} onMonth={(from, to) => setFilters({ from, to })} title="逐場得失分" />
        <VersusCard usName={TEAM_NAME} oppName={oppLabel} rows={versus} />
        <AreaChartCard wipe title="累積得失分差" subtitle="零線以上代表淨勝分" onPointClick={openGame} data={cumulative} series={{ key: 'diff', label: '累積得失分差' }} zeroLine formatValue={(v) => signedInt(Math.round(v))} />
        <LineChartCard wipe title="OPS / OBP 走勢" subtitle={summaries.length >= win ? `近 ${win} 場滾動平均${multi ? '（跨季時用 10 場，虛線是換季）' : ''}；點一下看那一場` : `目前 ${summaries.length} 場，為累計平均（滿 ${win} 場後改為近 ${win} 場滾動）；點一下看那一場`} onPointClick={openGame} data={opsTrend} breaks={opsBreaks} series={[{ key: 'ops', label: 'OPS' }, { key: 'obp', label: 'OBP' }]} formatValue={(v) => f3(v)} yWidth={52} />
        <BarChartCard wipe title="逐局得失分" subtitle={opponentFilter.length === 1 ? `對 ${opponentFilter[0]} 各局合計` : opponentFilter.length ? `對 ${opponentFilter.join('、')} 各局合計` : '所有比賽各局合計；篩選單一對手時會顯示其隊名'} data={innings} series={[{ key: 'us', label: TEAM_NAME }, { key: 'opp', label: oppLabel }]} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 md:gap-5">
        <SprayChart className="xl:col-span-2" title="打線落點分佈" subtitle="場內球落點" counts={spray.all} secondary={spray.hits} />
        {recent(false)}
      </div>
      <TeamSeasonsTable title="逐季戰績" subtitle={`依上方篩選；勝率 = 勝 ÷（勝＋敗）${seasonNote() ? `；${seasonNote()}` : ''}。點一列把篩選設成那一季`} rows={seasonRows}
        total={{ avg: team.avg, ops: team.ops, era: teamPitch.era }}
        onPick={(r) => { if (r.from) setFilters({ ...DEFAULT_FILTERS, from: r.from, to: r.to }) }}
        action={<Button variant="ghost" size="sm" to="/recordbook?view=team">紀錄簿 →</Button>}
        csvMeta={[`${TEAM_NAME} 逐季戰績`, scopeText(filters, s.games), `來源：${window.location.href}`]} />
    </>
  )
}

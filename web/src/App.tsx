import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { BrowserRouter, HashRouter, Link, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { PageLoading, WithData } from './components/layout/PageData'
import { PageErrorBoundary } from './components/layout/PageErrorBoundary'
import { RequireCoach, RequireLevel } from './components/layout/Gate'
import { ARCHIVE } from './config/archive'
import { useDataStore } from './store/data'
import { useAccess } from './hooks/useAccess'
import { hasDraft } from './record/draft'
import { useWaiting } from './record/waitingList'
import { markContentShown, whenContentShown } from './lib/contentShown'
import { fetchAhead } from './lib/staleFiles'
import { fetchEditor, fetchStory } from './components/ui/lazy'

// Each page is its own file to download (the charts, the Excel reader and the recording screen are big), so the first
// page opens sooner. Shortly after the site opens the other pages are fetched in the background, so moving to another
// page — even after the signal drops at the field — does not wait for the network: a reader gets the pages a reader
// opens, a 紀錄員／管理者 (or a site without a cloud) every page (STAFF_PAGES: the recording screen, the Excel reader…).
const PAGES = {
  overview: () => import('./pages/Overview'), batting: () => import('./pages/Batting'), pitching: () => import('./pages/Pitching'),
  fielding: () => import('./pages/Fielding'), players: () => import('./pages/Players'), games: () => import('./pages/Games'),
  game: () => import('./pages/GamePage'), live: () => import('./pages/Live'), photos: () => import('./pages/Photos'),
  lineup: () => import('./pages/Lineup'), record: () => import('./pages/Record'), import: () => import('./pages/Import'),
  dictionary: () => import('./pages/Dictionary'), guide: () => import('./pages/Guide'), versions: () => import('./pages/Versions'),
  accounts: () => import('./pages/Accounts'),
  notFound: () => import('./pages/NotFound'),
  // batch 3: 投手休息表, 紀錄員小抄
  pitcherRest: () => import('./pages/PitcherRest'), cheatSheet: () => import('./pages/CheatSheet'),
  records: () => import('./pages/Records'),
  print: () => import('./pages/Print'),
  pregame: () => import('./pages/Pregame'),
}
const page = <M,>(load: () => Promise<M>, name: keyof M) => lazy(() => load().then((m) => ({ default: m[name] as ComponentType })))
/** A page made of the team's data: nothing is drawn from it before the first answer (components/layout/PageData). 總覽,
 *  即時比分 and a game's page do their own waiting; the pages for making or explaining things need none. */
const dataPage = <M,>(load: () => Promise<M>, name: keyof M): ComponentType => {
  const Page = page(load, name)
  return function DataPage() { return <WithData load={load}><Page /></WithData> }
}
const OverviewPage = page(PAGES.overview, 'OverviewPage')
const BattingPage = dataPage(PAGES.batting, 'BattingPage')
const PitchingPage = dataPage(PAGES.pitching, 'PitchingPage')
const FieldingPage = dataPage(PAGES.fielding, 'FieldingPage')
const PlayersPage = dataPage(PAGES.players, 'PlayersPage')
const GamesPage = dataPage(PAGES.games, 'GamesPage')
const GamePage = page(PAGES.game, 'GamePage')
const LivePage = page(PAGES.live, 'LivePage')
const PhotosPage = dataPage(PAGES.photos, 'PhotosPage')
const LineupPage = dataPage(PAGES.lineup, 'LineupPage')
const RecordPage = page(PAGES.record, 'RecordPage')
const ImportPage = page(PAGES.import, 'ImportPage')
const DictionaryPage = page(PAGES.dictionary, 'DictionaryPage')
const GuidePage = page(PAGES.guide, 'GuidePage')
const VersionsPage = page(PAGES.versions, 'VersionsPage')
const AccountsPage = page(PAGES.accounts, 'AccountsPage')
const NotFoundPage = page(PAGES.notFound, 'NotFoundPage')
const PitcherRestPage = dataPage(PAGES.pitcherRest, 'PitcherRestPage')
const PregamePage = dataPage(PAGES.pregame, 'PregamePage')
const CheatSheetPage = page(PAGES.cheatSheet, 'CheatSheetPage')
const RecordsPage = dataPage(PAGES.records, 'RecordsPage')
const PrintPage = page(PAGES.print, 'PrintPage')

/** Pages only 紀錄員 and 管理者 open: a reader's phone does not download them ahead of time. */
const STAFF_PAGES: ReadonlySet<string> = new Set(['lineup', 'record', 'import', 'versions', 'accounts', 'cheatSheet', 'print'])

/**
 * Fetch the other pages in the background once the first one has shown its content (lib/contentShown: they used to
 * start 1.5 s in, beside the page's own files and its data): every page for the people who record (they lose the
 * signal at the field), the reader pages for everyone else, and nothing ahead of time for a reader who asked the
 * browser to save data.
 */
function usePrefetchPages() {
  const staff = useDataStore((s) => !s.cloud.configured || s.cloud.role === 'recorder' || s.cloud.role === 'admin')
  useEffect(() => {
    const saver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
    if (!staff && saver) return
    const all = () => {
      for (const [key, load] of Object.entries(PAGES)) if (staff || !STAFF_PAGES.has(key)) fetchAhead(load)
      // the big tools a page opens (components/ui/lazy): 限動 for everyone, 修改資料 for who may use it
      fetchAhead(fetchStory)
      if (staff) fetchAhead(fetchEditor)
    }
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback
    let t = 0, started = false
    const go = () => { if (started) return; started = true; t = window.setTimeout(() => (idle ? idle(all, { timeout: 4000 }) : all()), 2000) }
    const cancel = whenContentShown(go)
    const late = window.setTimeout(go, 15000)   // a page that never gets its data still lets the others in
    return () => { cancel(); window.clearTimeout(late); window.clearTimeout(t) }
  }, [staff])
}

/**
 * Says when the first page has something to show (lib/contentShown). It sits inside the pages' Suspense, so it only
 * mounts once the page's file has arrived; the data is in when the cloud has answered or this device has a copy.
 */
function ContentShown() {
  const ready = useDataStore((s) => s.cloud.status !== 'loading' || s.base.games.length > 0)
  useEffect(() => {
    if (!ready) return
    // two frames on: the page has been painted with what it has
    let b = 0
    const a = requestAnimationFrame(() => { b = requestAnimationFrame(markContentShown) })
    return () => { cancelAnimationFrame(a); cancelAnimationFrame(b) }
  }, [ready])
  return null
}

/** GitHub Pages serves from a sub-path; strip the trailing slash for the router basename. */
export const ROUTER_BASENAME = import.meta.env.BASE_URL.replace(/\/$/, '')

/**
 * 紀錄比賽 is for 紀錄員, but its 練習紀錄 (?practice=1) stays open to everyone, as before the levels: it never leaves
 * this device. Someone without the level gets the way in from the notice.
 */
function RecordRoute() {
  const [params] = useSearchParams()
  const access = useAccess()
  const practice = !ARCHIVE && params.get('practice') === '1'
  // (a game in progress on this device, or one that waits there for a network, stays in sight when the sign-in has ended;
  // nothing of it reaches the cloud until a 紀錄員 is signed in again)
  const { games: waiting } = useWaiting()
  const inPlay = !ARCHIVE && access.level < 2 && (hasDraft() || waiting.length > 0)
  const tryIt = <Link to="/record?practice=1" className="press inline-flex items-center h-10 px-5 rounded-full border border-border text-ink text-[14px] font-medium hover:bg-surface-2 transition-colors">先練習看看（不用登入、不會存檔）</Link>
  return <RequireLevel level={2} title="紀錄比賽" open={practice || inPlay} extra={tryIt}><RecordPage /></RequireLevel>
}

/** The site: every page inside the shell (sidebar, top bar, filters). */
function ShellRoutes() {
  const { pathname } = useLocation()
  return (
    <AppShell>
      <PageErrorBoundary resetKey={pathname}>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        {/* 身分分層 (hooks/useAccess): 1 球員, 2 紀錄員, 3 管理者; the rest is open to everyone */}
        <Route path="/batting" element={<RequireLevel level={1} title="打擊"><BattingPage /></RequireLevel>} />
        <Route path="/pitching" element={<RequireLevel level={1} title="投球"><PitchingPage /></RequireLevel>} />
        <Route path="/pitching/rest" element={<RequireLevel level={1} title="投手休息表"><PitcherRestPage /></RequireLevel>} />
        <Route path="/fielding" element={<RequireLevel level={1} title="守備"><FieldingPage /></RequireLevel>} />
        <Route path="/players" element={<RequireLevel level={1} title="球員"><PlayersPage /></RequireLevel>} />
        <Route path="/recordbook" element={<RecordsPage />} />
        <Route path="/games" element={<GamesPage />} />
        <Route path="/games/:id" element={<GamePage />} />
        <Route path="/live" element={<LivePage />} />
        <Route path="/pregame" element={<RequireCoach title="賽前近況"><PregamePage /></RequireCoach>} />
        <Route path="/photos" element={<PhotosPage />} />
        <Route path="/schedule" element={<Navigate to="/games?view=schedule" replace />} />
        <Route path="/lineup" element={<RequireLevel level={2} title="先發陣容"><LineupPage /></RequireLevel>} />
        <Route path="/record" element={<RecordRoute />} />
        <Route path="/import" element={<RequireLevel level={2} title="資料匯入"><ImportPage /></RequireLevel>} />
        <Route path="/dictionary" element={<DictionaryPage />} />
        <Route path="/guide" element={<GuidePage />} />
        <Route path="/guide/cheatsheet" element={<CheatSheetPage />} />
        <Route path="/versions" element={<RequireLevel level={3} title="網站版本"><VersionsPage /></RequireLevel>} />
        <Route path="/accounts" element={<RequireLevel level={3} title="帳號管理"><AccountsPage /></RequireLevel>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <ContentShown />
      </Suspense>
      </PageErrorBoundary>
    </AppShell>
  )
}

/** /print/…: a sheet of paper and its toolbar, without the shell (nothing else may end up on the printout). */
function PrintRoutes() {
  const { pathname } = useLocation()
  return (
    <PageErrorBoundary resetKey={pathname}>
      <Suspense fallback={<div className="p-6"><PageLoading /></div>}>
        <PrintPage />
      </Suspense>
    </PageErrorBoundary>
  )
}

export function AppRoutes() {
  usePrefetchPages()
  return (
    <Routes>
      <Route path="/print/*" element={<PrintRoutes />} />
      <Route path="*" element={<ShellRoutes />} />
    </Routes>
  )
}

/** The single-file build (Artifact / file://) has no server-side routing, so it uses hash routes. */
const USE_HASH = import.meta.env.VITE_ROUTER === 'hash'

export default function App() {
  if (USE_HASH) return <HashRouter><AppRoutes /></HashRouter>
  return (
    <BrowserRouter basename={ROUTER_BASENAME}>
      <AppRoutes />
    </BrowserRouter>
  )
}

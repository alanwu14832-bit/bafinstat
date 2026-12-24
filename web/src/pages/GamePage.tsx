import { useEffect, useMemo } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Button } from '../components/ui/Button'
import { GameView, type GameTab } from './GameView'
import { useAccess } from '../hooks/useAccess'
import { NotPlayed, notPlayed } from '../components/game/NotPlayed'
import { useStats } from '../hooks/useStats'
import { storedId } from '../data/intrasquad'
import { summarizeGame } from '../data/stats'
import { useLiveIds } from '../hooks/useLiveGames'
import { useFreshArrival } from '../hooks/useArrival'
import { NoData, PageLoading, SlowNote } from '../components/layout/PageData'

const TABS: GameTab[] = ['summary', 'box', 'bat', 'pit', 'feed', 'roster']

/**
 * The full game page (/games/:id): the same game as the quick view on 比賽, on its own page so it can be read at
 * length, shared, and linked straight to a tab or a half-inning (?tab=bat&inning=3). Closing returns to the list.
 */
export function GamePage() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const s = useStats()
  // the final score at the end of a shared address is for the chat's preview only (data/gameText scoreQuery)
  useEffect(() => {
    if (!params.has('s')) return
    setParams((now) => { const next = new URLSearchParams(now); next.delete('s'); return next }, { replace: true })
  }, [params, setParams])
  // (whatever the filter says; a 隊內賽 side's id opens the game it was made from)
  const game = s.full.games.find((g) => g.id === storedId(id))
  // (and again when the game starts or stops being recorded: 比賽進行中 instead of 勝／敗)
  const live = useLiveIds()
  const { level } = useAccess()
  const summary = useMemo(() => (game ? summarizeGame(s.full, game, live) : null), [game, s.full, live])
  const tab = params.get('tab') as GameTab | null
  const inning = Number(params.get('inning')) || undefined
  // (the router's own place in the list of pages, not the browser's count of them: that one never goes down again, so a
  // link opened from a chat, a player's page and the back button left an 「X」 that did nothing, 2026-12-23)
  const back = () => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate('/games?view=results', { replace: true }))
  // a link opened from a chat: this device has never read the site, or its copy from last time is older than the game
  const fresh = useFreshArrival()
  if (!summary && fresh !== 'here') return fresh === 'failed' ? <NoData /> : <PageLoading note={<SlowNote />} />
  if (!summary) return <Card><EmptyState title="找不到這場比賽" description={`比賽 ID ${id} 不在目前的資料裡。`} action={<Button size="sm" variant="outline" to="/games?view=results">回比賽列表</Button>} /></Card>
  if (notPlayed(s.full, game!, live, level >= 2)) return <NotPlayed game={game!} mode="page" onClose={back} />
  return <GameView key={game!.id} summary={summary} mode="page" onClose={back} initialTab={tab && TABS.includes(tab) ? tab : inning ? 'bat' : 'summary'} inning={inning} />
}

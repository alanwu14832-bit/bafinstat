import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { TEAM_NAME } from '../data/seed'
import { mdWeek } from '../data/pitchRest'
import { useDataStore } from '../store/data'
import { score } from './model'
import { useWaiting, type WaitingGame } from './waitingList'

/** The games finished without a network that wait on this device (record/waitingList), and those sent since the page was
 *  opened. `onOpen`: back into the recording page, where there is room for it. */
export function WaitingGames({ onOpen, onAgain }: { onOpen: ((w: WaitingGame) => void) | null; onAgain?: () => void }) {
  const { games, sent, busy } = useWaiting()
  const canSave = useDataStore((s) => !!s.cloud.user && s.cloud.isEditor)
  if (!games.length && !sent.length) return null
  const line = (w: WaitingGame) => busy === w.at ? '上傳中…'
    : w.asks ? '另一台裝置也有這場的紀錄，要你決定用哪一份'
      : !canSave ? '存在這台裝置，紀錄員登入後會自動上傳'
        : w.error ? `沒有存成功：${w.error}`
          : '存在這台裝置：回到有網路的地方再打開網站，就會自動上傳'
  return (
    <Card title={games.length ? '還沒上傳的比賽' : '已上傳'} still flush>
      <ul className="divide-y divide-[var(--border)]">
        {games.map((w) => {
          const sc = score(w.state)
          return (
            <li key={w.at} className="flex items-center gap-3 px-5 py-3 flex-wrap">
              <div className="min-w-0 flex-1 basis-56">
                <div className="text-[14px] font-medium text-ink tnum">{mdWeek(w.state.game.date)}　{TEAM_NAME} {sc.us}：{sc.opp} {w.state.game.opponent}</div>
                <div role="status" className={w.asks || w.error ? 'text-[12px] text-warning-text' : 'text-[12px] text-muted'}>{line(w)}</div>
              </div>
              {w.error && canSave && onAgain && <Button size="sm" variant="outline" onClick={onAgain} disabled={!!busy}>再試一次</Button>}
              {onOpen && <Button size="sm" variant={w.asks ? 'primary' : 'ghost'} onClick={() => onOpen(w)} disabled={busy === w.at}>{w.asks ? '處理' : '打開'}</Button>}
            </li>
          )
        })}
        {sent.map((g) => (
          <li key={g.id} className="px-5 py-3">
            <div role="status" className="text-[14px] text-ink tnum">{g.label} 已上傳　<Link to={`/games?game=${encodeURIComponent(g.id)}`} className="text-[13px] text-ink-2 hover:text-ink underline underline-offset-2">看這場</Link></div>
            {g.notes.length > 0 && <ul className="mt-1 text-[12px] text-ink-2 list-disc pl-5">{g.notes.map((n) => <li key={n}>請核對：{n}</li>)}</ul>}
          </li>
        ))}
      </ul>
    </Card>
  )
}

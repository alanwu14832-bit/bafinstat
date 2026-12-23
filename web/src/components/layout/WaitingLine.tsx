import { CloudUpload } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { ARCHIVE } from '../../config/archive'
import { md } from '../../lib/dates'
import { useWaiting } from '../../record/waitingList'
import { useDataStore } from '../../store/data'

/** Is a finished game still on this device alone (record/waitingList)? 紀錄 in the menus carries a dot then. */
export const useGameWaits = (): boolean => useWaiting().games.length > 0 && !ARCHIVE

/**
 * A finished game that waits on this device and does not go up by itself: another device has it too, the database would not
 * take it, or nobody who may save is signed in. Said on every page but 紀錄比賽, whose own card says it (2026-12-23: a
 * recorder who had gone on to another page never heard of it).
 */
export function WaitingLine() {
  const { games } = useWaiting()
  const { pathname } = useLocation()
  const cloud = useDataStore((s) => s.cloud)
  if (ARCHIVE || !cloud.configured || pathname === '/record' || !cloud.authReady || (cloud.user && cloud.role === undefined)) return null
  const canSave = !!cloud.user && cloud.isEditor
  const w = games.find((x) => x.asks) ?? (canSave ? games.find((x) => x.error) : games[0])
  if (!w) return null
  return (
    <div role="status" className="print:hidden max-w-[var(--content-max)] mx-auto px-4 md:px-10 pt-4 -mb-2">
      <div className="flex items-center gap-2 flex-wrap rounded-[12px] bg-[color-mix(in_srgb,var(--warning)_14%,var(--surface))] px-3 py-2 text-[13px] text-ink">
        <CloudUpload className="size-4 shrink-0 text-warning-text" />
        <span className="min-w-0 flex-1 basis-56">{md(w.state.game.date)} vs {w.state.game.opponent} 還沒上傳：{!canSave ? '要用紀錄員帳號登入' : w.asks ? '另一台裝置也有這場的紀錄' : '沒有存成功'}</span>
        <Link to="/record" className="tap-44 text-[13px] font-medium underline underline-offset-2">{canSave ? '去處理' : '去登入'}</Link>
      </div>
    </div>
  )
}

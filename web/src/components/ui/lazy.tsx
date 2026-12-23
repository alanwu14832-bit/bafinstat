import { useRef, type ComponentProps } from 'react'
import { onDemand, type PartWait } from '../../lib/onDemand'
import { Button } from './Button'
import { Sheet } from './Sheet'
import { Skeleton } from './Skeleton'
import type { GameEditor as GameEditorType } from './GameEditor'
import type { PlayerPhotoDialog as PlayerPhotoDialogType } from './PlayerPhotoDialog'
import type { StoryDialog as StoryDialogType } from './StoryDialog'

/**
 * The big tools a page opens, each in a file of its own: 修改資料 (紀錄員／管理者), the 限動 desk, the 球員卡照片 dialog
 * (管理者). 比賽, the most-read page, used to bring the first two, and the chart library, before it showed a single game:
 * 319 KB instead of 112 (2026-12-23). Pages import them from here, as they do the charts (components/charts/lazy);
 * App.tsx fetches 修改資料 and 限動 a moment after the page has its content, so at the field they are already on the
 * device. (The recording page, which opens 修改資料 in the middle of a game, still carries it.)
 */
const Editor = onDemand(() => import('./GameEditor').then((m) => m.GameEditor))
const Story = onDemand(() => import('./StoryDialog').then((m) => m.StoryDialog))
const Photo = onDemand(() => import('./PlayerPhotoDialog').then((m) => m.PlayerPhotoDialog))
export const fetchEditor = Editor.ahead
export const fetchStory = Story.ahead

function ToolWait({ failed, again, onClose }: PartWait & { onClose: () => void }) {
  if (!failed) return <div aria-busy="true" aria-label="載入中" className="flex flex-col gap-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-48 w-full" /></div>
  return (
    <div role="status" className="flex flex-col items-start gap-3 text-[13px] text-ink-2">
      沒有載入成功，可能是網路不穩。
      <div className="flex gap-2"><Button size="sm" variant="primary" onClick={again}>再試一次</Button><Button size="sm" variant="ghost" onClick={onClose}>關閉</Button></div>
    </div>
  )
}

function SheetWait({ open, label, onClose, ...w }: PartWait & { open: boolean; label: string; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} ariaLabel={label} side="bottom" desktopFrom="sm" panelClassName="sm:max-w-lg"><div className="p-5"><ToolWait {...w} onClose={onClose} /></div></Sheet>
}

export function GameEditor(p: ComponentProps<typeof GameEditorType>) {
  return <Editor props={p} wait={(w) => <ToolWait {...w} onClose={p.onCancel} />} />
}

export function StoryDialog(p: ComponentProps<typeof StoryDialogType>) {
  // (its file is asked for at the first tap; from then on it stays, so closing it can be seen)
  const used = useRef(false)
  if (p.open) used.current = true
  if (!used.current) return null
  return <Story props={p} wait={(w) => <SheetWait {...w} open={p.open} label="分享限時動態" onClose={p.onClose} />} />
}

export function PlayerPhotoDialog(p: ComponentProps<typeof PlayerPhotoDialogType>) {
  return <Photo props={p} wait={(w) => <SheetWait {...w} open={p.open} label="球員卡照片" onClose={p.onClose} />} />
}

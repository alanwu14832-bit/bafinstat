import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '../../lib/format'

/** Where the top bar takes a page's own buttons in. */
export const BAR_SLOT = 'bar-actions'

/**
 * A page's own buttons at the right end of the top bar (2026-12-24: 比賽通知 and 大螢幕 on 即時比分, 分享 on a game): the page itself opens
 * with its board. Without a bar on the screen they stand where they are written.
 */
export function BarActions({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => { setSlot(document.getElementById(BAR_SLOT)) }, [])
  return slot ? createPortal(children, slot) : <div className="flex justify-end gap-1">{children}</div>
}

/** One of them: a 44 px target, the icon alone on a phone. */
export const BarButton = ({ icon, label, onClick, popup, className }: { icon: ReactNode; label: string; onClick: () => void; popup?: boolean; className?: string }) => (
  <button type="button" onClick={onClick} aria-label={label} title={label} aria-haspopup={popup ? 'dialog' : undefined}
    className={cx('h-11 min-w-11 px-2 -my-1 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] text-[14px] font-bold text-ink whitespace-nowrap cursor-pointer hover:bg-surface-2 [&_svg]:size-5 [&_svg]:shrink-0', className)}>
    {icon}<span className="hidden lg:inline">{label}</span>
  </button>
)

import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { cx } from '../../lib/format'

/** Where the top bar takes a page's own buttons in, and its own title in place of the menu's name for it. */
export const BAR_SLOT = 'bar-actions', BAR_TITLE = 'bar-title'

/**
 * A page's own buttons at the right end of the top bar (2026-12-24: 比賽通知 and 大螢幕 on 即時比分, 分享 on a game): the page itself opens
 * with its board. Without a bar on the screen they stand where they are written.
 */
export function BarActions({ children }: { children: ReactNode }) {
  const slot = useSlot(BAR_SLOT)
  return slot ? createPortal(children, slot) : <div className="flex justify-end gap-1">{children}</div>
}

const BAR_BUTTON = 'h-11 min-w-11 px-2 -my-1 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] text-[14px] font-bold text-ink whitespace-nowrap cursor-pointer hover:bg-surface-2 disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0'

const useSlot = (id: string) => {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => { setSlot(document.getElementById(id)) }, [id])
  return slot
}

/** A page one step into the menu (a game): the way back and what the page is, at the left end of the bar. */
export function BarTitle({ onBack, backLabel, children }: { onBack: () => void; backLabel: string; children: ReactNode }) {
  const slot = useSlot(BAR_TITLE)
  const row = (
    <div className="flex items-center min-w-0">
      <button type="button" onClick={onBack} aria-label={backLabel} title={backLabel} className="h-11 w-10 -ml-3 shrink-0 inline-flex items-center justify-center rounded-[var(--radius-sm)] text-ink cursor-pointer hover:bg-surface-2"><ChevronLeft aria-hidden className="size-6" /></button>
      {children}
    </div>
  )
  return slot ? createPortal(row, slot) : row
}

/** One of them: a 44 px target, the icon alone where the bar is narrow. `to`: a page of the site; `href`: one outside it. */
export function BarButton({ icon, label, title = label, onClick, to, href, popup, tone, short, disabled, className }: {
  icon: ReactNode; label: string; title?: string; onClick?: () => void; to?: string; href?: string; popup?: boolean; tone?: 'critical'; /** the icon alone at every width */ short?: boolean; disabled?: boolean; className?: string
}) {
  const cls = cx(BAR_BUTTON, tone === 'critical' && 'text-critical-text', className), inner = <>{icon}<span className={cx('hidden', !short && 'xl:inline app:min-[1000px]:inline')}>{label}</span></>
  if (to) return <Link to={to} aria-label={label} title={title} className={cls}>{inner}</Link>
  if (href) return <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={title} className={cls}>{inner}</a>
  return <button type="button" disabled={disabled} onClick={onClick} aria-label={label} title={title} aria-haspopup={popup ? 'dialog' : undefined} className={cls}>{inner}</button>
}

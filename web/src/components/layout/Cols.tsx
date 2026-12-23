import type { ReactNode } from 'react'
import { cx } from '../../lib/format'

/**
 * Cards side by side, by the room the page has rather than the window (a docked 球員快看 or an open sidebar takes a third of it):
 * `className` says the columns with container variants, e.g. `@4xl:grid-cols-2`. The space between them is the page's own.
 */
export const Cols = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className="@container"><div className={cx('grid grid-cols-1 gap-[var(--page-gap)] items-stretch [&>*]:min-w-0', className)}>{children}</div></div>
)

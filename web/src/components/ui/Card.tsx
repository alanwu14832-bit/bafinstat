import type { ReactNode } from 'react'
import { useSaid } from '../../hooks/useSaid'
import { cx } from '../../lib/format'
import { useInfoNote } from './InfoNote'

export interface CardProps {
  title?: ReactNode
  /** What the card shows and how to read it: folded behind the ⓘ next to the title (shown as is when there is no title). */
  subtitle?: ReactNode
  /** Open with the explanation showing (it says something the reader must not miss, e.g. 「這場有 2 項待核對」). */
  noteOpen?: boolean
  action?: ReactNode
  /** A short button that keeps its place beside the title on a phone, where `action` takes a line of its own under it. */
  corner?: ReactNode
  children?: ReactNode
  className?: string
  bodyClassName?: string
  /** Remove body padding (tables and lists run edge to edge). */
  flush?: boolean
  /** Anchor for links such as /pitching?sort=era#stats; clears the sticky top bar when scrolled to (on a game page the pinned header too). */
  id?: string
  /** a card without a title of its own: what a screen reader calls it */
  label?: string
}

/** The one container: white surface floating on the gray ground with a soft shadow, no border. Header and body share the
 *  same inset (--card-x: 20px; on the pages of components/layout/nine.ts 12 on a phone, 24 wider, under a 28px title). */
export function Card({ title, subtitle, noteOpen, action, corner, children, className, bodyClassName, flush, id, label }: CardProps) {
  const [said, over] = useSaid()
  const hasHeader = !!(title || subtitle || action || corner)
  const info = useInfoNote(title ? subtitle : null, { what: typeof title === 'string' ? title : undefined, open: noteOpen, className: corner ? 'col-span-2' : undefined })
  const cls = cx('bg-surface rounded-[var(--radius)] shadow-[var(--shadow-card)] flex flex-col min-w-0', id && 'scroll-mt-[var(--game-pin,calc(112px-var(--bars-top)))]', className)
  const body = (
    <>
      {hasHeader && (
        <header className={cx(corner ? 'grid grid-cols-[minmax(0,1fr)_auto] sm:flex' : 'flex flex-col', 'sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-2 sm:gap-x-4 px-[var(--card-x)] pt-[var(--card-y)]', flush ? 'pb-[var(--card-hbf)] border-b-[length:var(--card-rule)] border-border' : 'pb-[var(--card-hb)]')}>
          {/* (with a `corner`: title | corner, then the note and the action over the whole width) */}
          <div className={cx(!!corner && 'contents sm:block', 'min-w-0 sm:flex-1 sm:min-w-[9rem]')}>
            {title && <div className="flex items-center gap-1.5 min-w-0"><h2 className="card-title text-ink">{title}</h2>{info.button}<span aria-hidden data-said={said ? '' : undefined} className="flex-1 min-w-0 truncate pl-1.5 figure-body text-[14px] text-ink-2 print:hidden">{said}</span></div>}
            {title ? info.panel : subtitle && <p className="text-xs text-muted leading-4 mt-0.5">{subtitle}</p>}
          </div>
          {action && <div className={cx('min-w-0 max-w-full flex items-center sm:justify-end gap-2 flex-wrap sm:-my-1', !!corner && 'col-span-2')}>{action}</div>}
          {corner && <div className="col-start-2 row-start-1 self-center flex items-center sm:self-start sm:-my-1 sm:-ml-2">{corner}</div>}
        </header>
      )}
      {/* (clip, not hidden: a table's sticky header and first column go on working) */}
      <div className={cx(flush ? cx('overflow-clip rounded-b-[var(--radius)]', !hasHeader && 'rounded-t-[var(--radius)]') : hasHeader ? 'px-[var(--card-x)] pb-[var(--card-y)]' : 'px-[var(--card-x)] py-[var(--card-y)]', 'min-w-0 flex-1', bodyClassName)}>{children}</div>
    </>
  )
  return <section id={id} aria-label={label} className={cls} {...over}>{body}</section>
}

/** Heading for a group of components that does not need a box around it. */
export function SectionHeading({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <h2 className="text-[17px] text-ink leading-6">{title}</h2>
        {description && <p className="text-xs text-muted mt-0.5">{description}</p>}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  )
}

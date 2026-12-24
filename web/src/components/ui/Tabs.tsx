import { motion } from 'framer-motion'
import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { cx } from '../../lib/format'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { EdgeFade, useMoreRight } from './ScrollFade'

export interface TabItem<T extends string = string> {
  value: T
  label: string
  count?: number
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[]
  value: T
  onChange: (value: T) => void
  size?: 'sm' | 'md'
  /** 'title': the tabs are the card's own title (文字轉播｜Box Score), in the serif, the picked one underlined; 'chips': a page's views on
   *  the row under its opening, as 區塊快捷鈕's */
  look?: 'title' | 'chips'
  className?: string
  'aria-label'?: string
}

/** Segmented control. One shared style for every "pick one of a few" control on the site. On a narrow screen the strip
 *  scrolls sideways: its right edge fades while tabs are hidden there, and the picked tab comes into view (the strip
 *  only: the page stays where it is). */
export function Tabs<T extends string>({ items, value, onChange, size = 'md', look, className, ...rest }: TabsProps<T>) {
  const layoutId = useId()
  const reduced = usePrefersReducedMotion()
  const strip = useRef<HTMLDivElement>(null)
  const more = useMoreRight(strip)
  const shown = useRef(false)
  useEffect(() => {
    const box = strip.current, tab = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    const first = !shown.current
    shown.current = true
    if (!box || !tab || box.scrollWidth <= box.clientWidth) return
    const b = box.getBoundingClientRect(), t = tab.getBoundingClientRect()
    // (40 px: clear of the fade, with the next tab's edge showing)
    const by = t.right > b.right - 40 ? t.right - b.right + 40 : t.left < b.left + 40 ? t.left - b.left - 40 : 0
    if (by) box.scrollTo?.({ left: box.scrollLeft + by, behavior: first || reduced ? 'auto' : 'smooth' })
  }, [value, reduced])
  if (look === 'title') return (
    <div role="tablist" aria-label={rest['aria-label']} className={cx('flex gap-6', className)}>
      {items.map((item) => (
        <button key={item.value} role="tab" type="button" aria-selected={item.value === value} onClick={() => onChange(item.value)}
          className={cx('relative h-11 p-0 font-display font-bold text-[20px] md:text-[28px] leading-[1.3] whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none', item.value === value ? 'text-ink' : 'text-ink-2 hover:text-ink')}>
          {item.label}
          <span aria-hidden className={cx('absolute inset-x-0 bottom-0 h-[3px] bg-ink transition-opacity motion-reduce:transition-none', item.value !== value && 'opacity-0')} />
        </button>
      ))}
    </div>
  )
  if (look === 'chips') return (
    <div ref={strip} role="tablist" aria-label={rest['aria-label']} className={cx('flex gap-1.5 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)}>
      {items.map((item) => (
        <button key={item.value} role="tab" type="button" aria-selected={item.value === value} onClick={() => onChange(item.value)}
          className={cx('tap-44 relative shrink-0 h-9 px-3.5 rounded-full text-[14px] font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none focus-visible:[outline-offset:-2px]',
            item.value === value ? 'bg-ink text-bg' : 'bg-surface text-ink-2 ring-1 ring-inset ring-[var(--border)] hover:text-ink')}>
          {item.label}{item.count !== undefined && <span className="ml-1.5 tnum font-normal opacity-75">{item.count}</span>}
        </button>
      ))}
    </div>
  )
  return (
    <div className={cx('relative inline-flex min-w-0 max-w-full', className)}>
      <div ref={strip} role="tablist" aria-label={rest['aria-label']} className="inline-flex grow min-w-0 items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-surface-2 overflow-x-auto">
        {items.map((item) => {
          const active = item.value === value
          return (
            <button
              key={item.value}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onChange(item.value)}
              className={cx(
                'tap-44 relative rounded-[6px] whitespace-nowrap font-medium transition-colors cursor-pointer motion-reduce:transition-none focus-visible:[outline-offset:-2px]',
                size === 'sm' ? 'h-9 px-3 text-[12px] pointer-fine:h-7 pointer-fine:px-2.5' : 'h-10 px-3.5 text-[13px] pointer-fine:h-8 pointer-fine:px-3',
                active ? 'text-ink' : 'text-ink-2 hover:text-ink',
              )}
            >
              {active && (
                <motion.span layoutId={layoutId} className="absolute inset-0 rounded-[6px] bg-surface shadow-[0_1px_2px_rgba(0,0,0,0.08),0_0_0_1px_var(--border)]"
                  transition={reduced ? { duration: 0 } : { type: 'spring', visualDuration: 0.25, bounce: 0.05 }} />
              )}
              <span className="relative">
                {item.label}
                {item.count !== undefined && <span className="ml-1.5 text-muted tnum font-normal">{item.count}</span>}
              </span>
            </button>
          )
        })}
      </div>
      {/* (in the strip's own colour: it also stands on the page's grey, where the surface's white showed as a block) */}
      <span className="contents" style={{ '--surface': 'var(--surface-2)' } as CSSProperties}><EdgeFade show={more} className="rounded-r-[var(--radius-sm)]" /></span>
    </div>
  )
}

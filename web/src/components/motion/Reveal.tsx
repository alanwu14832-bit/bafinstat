import { useLayoutEffect, useRef, useState } from 'react'
import { motion, type HTMLMotionProps } from 'framer-motion'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { viewTransitionActive } from '../../lib/viewTransition'

export const EASE = [0.23, 1, 0.32, 1] as const

/**
 * Fades and rises its content the first time it scrolls into view. Wrap sections and cards with it;
 * `delay` staggers siblings; `x` makes it come in from the side instead (a row of things to choose from). Honors
 * prefers-reduced-motion (renders static). Its element carries `reveal`: on paper it shows without having been scrolled
 * to (index.css's print rules, 2026-12-22).
 */
export function Reveal({ delay = 0, y = 8, x = 0, as = 'div', className, ...rest }: HTMLMotionProps<'div'> & { delay?: number; y?: number; x?: number; as?: 'div' | 'section' }) {
  const reduced = usePrefersReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  // Something that mounts above the fold (or that the page has already scrolled past, e.g. after a jump
  // or a restored scroll position) shows immediately; only content below the viewport waits to scroll in.
  const [animated, setAnimated] = useState(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const top = el.getBoundingClientRect().top
    if (top < 0 || top < window.innerHeight * 0.85) setAnimated(false)
  }, [])
  const Tag = as === 'section' ? motion.section : motion.div
  // arriving inside a view transition (lib/viewTransition): the browser is already carrying the page in
  const [carried] = useState(viewTransitionActive)
  const cls = cx('reveal', className)
  if (reduced || carried) return <Tag className={cls} {...rest} />
  if (!animated) return <Tag ref={ref} className={cls} initial={{ opacity: 0, y: y * 0.5, x: x * 0.5 }} animate={{ opacity: 1, y: 0, x: 0 }} transition={{ duration: 0.3, ease: EASE, delay }} {...rest} />
  return (
    <Tag
      ref={ref}
      className={cls}
      initial={{ opacity: 0, y, x }}
      whileInView={{ opacity: 1, y: 0, x: 0 }}
      viewport={{ once: true, margin: '100000px 0px -8% 0px' }}
      transition={{ duration: x ? 0.5 : 0.32, ease: EASE, delay }}
      {...rest}
    />
  )
}

/** Route-level transition: content fades and rises when the page changes. */
export function PageTransition({ id, className: cls = 'flex flex-col gap-6 md:gap-8', children }: { id: string; className?: string; children: React.ReactNode }) {
  const reduced = usePrefersReducedMotion()
  if (reduced) return <div className={cls}>{children}</div>
  return (
    <motion.div key={id} initial={viewTransitionActive() ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.42, ease: EASE }} className={cls}>
      {children}
    </motion.div>
  )
}

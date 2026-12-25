import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { BASE, EASE } from '../../lib/motion'
import { viewTransitionActive } from '../../lib/viewTransition'

/** Another page: it comes up out of the ground colour where it stands (2026-12-25: it and every card on it used to rise as well). Arriving
 *  inside a view transition (lib/viewTransition) the browser is already carrying it in. */
export function PageTransition({ id, className: cls = 'flex flex-col gap-6 md:gap-8', children }: { id: string; className?: string; children: ReactNode }) {
  const reduced = usePrefersReducedMotion()
  if (reduced) return <div className={cls}>{children}</div>
  return (
    <motion.div key={id} initial={viewTransitionActive() ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: BASE, ease: EASE }} className={cls}>
      {children}
    </motion.div>
  )
}

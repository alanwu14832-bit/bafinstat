import { forwardRef, type ButtonHTMLAttributes, type MouseEventHandler, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { EASE, FAST } from '../../lib/motion'

export type ButtonVariant = 'primary' | 'outline' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  /** Render as a router link. */
  to?: string
  /** Render as a plain anchor (download links). */
  href?: string
  download?: boolean | string
}

const variantCls: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-bg hover:bg-[color-mix(in_srgb,var(--ink)_86%,var(--bg))] active:bg-[color-mix(in_srgb,var(--ink)_78%,var(--bg))]',
  outline: 'bg-surface-3/70 text-ink hover:bg-surface-3 active:bg-[color-mix(in_srgb,var(--surface-3)_80%,var(--ink))]',
  ghost: 'bg-transparent text-ink-2 hover:bg-surface-3/70 hover:text-ink active:bg-surface-3',
}
const sizeCls: Record<ButtonSize, string> = {
  sm: 'tap-44 h-9 pointer-fine:h-8 px-3 text-[13px] gap-1.5 [&>svg]:size-3.5',
  md: 'h-11 pointer-fine:h-9 px-4 text-sm gap-2 [&>svg]:size-4',
  lg: 'h-11 px-5 text-[15px] gap-2 [&>svg]:size-4',
}
const base =
  'inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap select-none ' +
  'transition-[background-color,color,border-color] duration-[var(--dur-fast)] motion-reduce:transition-none disabled:opacity-50 disabled:pointer-events-none cursor-pointer [&>svg]:shrink-0'

const MotionLink = motion.create(Link)

/** The one button. Primary is the ink-colored action; the brand accent is reserved for highlights. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'outline', size = 'md', icon, to, href, download, className, children, type = 'button', ...rest },
  ref,
) {
  const cls = cx(base, variantCls[variant], sizeCls[size], !children && 'px-0 aspect-square', className)
  const reduced = usePrefersReducedMotion()
  // press feedback on pointer-down, release springs back (critically damped)
  const press = reduced ? {} : { whileTap: { scale: 0.97 }, transition: { duration: FAST, ease: EASE } }
  // (a link takes a click handler too: 球員快看's 看完整球員頁 goes through a view transition)
  if (to) return <MotionLink data-press="none" to={to} className={cls} aria-label={rest['aria-label']} title={rest.title} onClick={rest.onClick as unknown as MouseEventHandler<HTMLAnchorElement> | undefined} {...press}>{icon}{children}</MotionLink>
  if (href) return <motion.a data-press="none" href={href} download={download} className={cls} aria-label={rest['aria-label']} title={rest.title} target={/^https?:/.test(href) ? '_blank' : undefined} rel={/^https?:/.test(href) ? 'noreferrer' : undefined} {...press}>{icon}{children}</motion.a>
  return (
    <motion.button ref={ref} type={type} data-press="none" className={cls} {...press} {...(rest as object)}>
      {icon}
      {children}
    </motion.button>
  )
})

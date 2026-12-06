import { useState } from 'react'
import { cx } from '../../lib/format'
import { TEAM, teamAsset } from '../../config/team'

/** The site's own mark is 512 px (the tab icon, the home screen); the pages draw it at 18-34 px, so they ask for the
 *  128 px copy beside it (public/mark-s.png) first. A mark given as another file or a URL has no small copy. */
const SMALL = TEAM.mark === 'mark.png' ? 'mark-s.png' : null

/** Team mark (VITE_TEAM_MARK, default public/mark.png) on a white tile; falls back to the monogram if it is missing. */
export function TeamLogo({ size = 32, className }: { size?: number; className?: string }) {
  // 0 = the small copy, 1 = the mark itself, 2 = the monogram
  const [step, setStep] = useState(SMALL && size <= 64 ? 0 : 1)
  const src = teamAsset(step === 0 && SMALL ? SMALL : TEAM.mark)
  if (step === 2) {
    return (
      <span aria-hidden style={{ width: size, height: size }} className={cx('shrink-0 rounded-[8px] bg-ink text-bg font-semibold inline-flex items-center justify-center', className)}>
        <span style={{ fontSize: size * 0.56 }}>{TEAM.monogram}</span>
      </span>
    )
  }
  return (
    <span style={{ width: size, height: size }} className={cx('shrink-0 rounded-[8px] overflow-hidden bg-white border border-border inline-flex items-center justify-center', className)}>
      <img src={src} alt={TEAM.short} width={size} height={size} className="block object-contain" style={{ width: size * 0.92, height: size * 0.92 }} onError={() => setStep((x) => x + 1)} draggable={false} />
    </span>
  )
}

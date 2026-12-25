/**
 * 動畫的一套尺寸 (2026-12-25, the user's pick of the motion proposal: 「長度約 20 種改成 4 種、快慢 9 種改成 1 種、彈跳 11 種改成 1 種」).
 * Movement does three things here and no others: something opens (滑到哪，哪裡打開), something goes along to where it is next (跟著走),
 * plates are hung on a board (掛上去). The same lengths and the curve stand in styles/tokens.css (`--dur-*`, `--ease-out`) for what the
 * stylesheet moves; src/test/motion.test.ts keeps every other length, curve and spring out. 得分動畫 (lib/scoreMotion), the photo card of a
 * home run and the rolling figures have their own clock.
 */
/** in seconds, for framer-motion: answers to a press or a hover | something comes or goes | a larger part of it | something opens */
export const FAST = 0.15, BASE = 0.2, SLOW = 0.3, OPEN = 0.48
export const EASE = [0.32, 0.72, 0, 1] as const
export const EASE_CSS = `cubic-bezier(${EASE.join(', ')})`
export const SPRING = { type: 'spring', visualDuration: SLOW, bounce: 0.12 } as const
/** what leaves, or is held by the finger, does not bounce */
export const SPRING_OUT = { ...SPRING, bounce: 0 } as const

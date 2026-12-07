import { TEAM, teamAsset } from './team'

declare const __TEAM_HERO__: { photo: string; mobile: string } | undefined

/**
 * 總覽's 開場形象區: the team photo, when the deployment has one (vite.config.ts checks at build time that the file in
 * web/public is there, so a site without a photo never asks for a missing picture). `mobile` is the upright crop for phones.
 */
const found = typeof __TEAM_HERO__ === 'undefined' ? { photo: '', mobile: '' } : __TEAM_HERO__
export const HERO = {
  photo: found.photo ? teamAsset(found.photo) : '',
  mobile: found.mobile ? teamAsset(found.mobile) : '',
  focus: TEAM.heroFocus,
}

/**
 * The opening photo ahead of the page (2026-12-07): it is the largest thing on 總覽's first screen, and the page only
 * asked for it once it had been drawn (a slow phone got it 2.5 s after the words). main.tsx calls `fetchHeroAhead` on
 * the front page as soon as the app runs; SeasonHero asks `heroArrived` and shows a photo that is already here at once
 * (one that is still on its way fades in as before).
 */
let ahead: HTMLImageElement | null = null
export function fetchHeroAhead() {
  if (ahead || !HERO.photo || typeof Image === 'undefined') return
  ahead = new Image()
  ahead.src = HERO.mobile && window.matchMedia?.('(max-width: 639px)').matches ? HERO.mobile : HERO.photo
}
export const heroArrived = () => !!ahead && ahead.complete && ahead.naturalWidth > 0

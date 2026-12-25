/**
 * 即時比分 as a reader sees it (2026-12-24, the new board): the one place in the tests that knows the board's markup, so that a test
 * says what must be on the board, not where in the page it stands.
 */
import { screen, within } from '@testing-library/react'

/** A test about what stands on the board, not about how it gets there: reduced motion, so no play is shown first. Returns the undo. */
export function noMotion() {
  const real = window.matchMedia
  window.matchMedia = ((q: string) => ({ ...real(q), media: q, matches: q.includes('prefers-reduced-motion'), addEventListener: () => undefined, removeEventListener: () => undefined })) as typeof window.matchMedia
  return () => { window.matchMedia = real }
}

export const boardEl = (root: ParentNode = document) => root.querySelector<HTMLElement>('[data-board-layout]')!
const cellText = (c: HTMLElement) => c.textContent!.replace('還沒打', '')
/** Everything on the board: the inning, the count, both lines (visitors first), the last play as a whole and in its short words. */
export function readBoard(root: ParentNode = document) {
  const el = boardEl(root), t = within(within(el).getByRole('table', { name: '逐局比分' }))
  const rows = t.getAllByRole('row').slice(1).map((r) => { const cells = within(r).getAllByRole('cell').map(cellText); return { name: within(r).getByRole('rowheader').querySelector('.sr-only')!.textContent!, innings: cells.slice(0, -3), r: cells.at(-3)!, h: cells.at(-2)!, e: cells.at(-1)! } })
  const last = el.querySelector('[data-last]')!
  return {
    el, inning: el.querySelector('[data-inning]')!.textContent!, at: el.querySelector('[data-inning]')!.getAttribute('data-inning'),
    count: within(el).queryByRole('img', { name: /出局$/ })?.getAttribute('aria-label') ?? null,
    lamps: [...el.querySelectorAll('[data-lamp]')].map((x) => x.getAttribute('data-lamp')),
    /** the two large plates, visitors first */
    scores: [...el.querySelectorAll<HTMLElement>('[data-hung]')].filter((x) => !x.closest('[role="table"]')).slice(0, 2).map((x) => x.getAttribute('data-hung')),
    rows, batting: [...el.querySelectorAll<HTMLElement>('span')].filter((x) => x.textContent === '進攻中' && x.style.visibility === 'visible').length,
    bases: within(el).getAllByRole('img')[0].getAttribute('aria-label'),
    last: last.parentElement!.querySelector('.sr-only')!.textContent!, said: last.getAttribute('data-last')!, plaque: el.querySelector('[data-plaque]')?.getAttribute('data-plaque') ?? null,
  }
}
/** The strip under the board: who is at bat (or our pitcher while they are). */
export const atBatEl = () => screen.findByRole('region', { name: '本打席' })
export function readAtBat(el: HTMLElement) {
  const q = within(el), pair = (label: string) => { const l = [...el.querySelectorAll('div')].find((d) => d.firstChild?.nodeType === 3 && d.firstChild.textContent === label); return l ? l.querySelector('span')!.textContent! : null }
  return {
    who: q.queryByRole('heading')?.textContent ?? null, text: el.textContent!,
    figures: [...el.querySelectorAll('dl > div')].map((d) => [d.querySelector('dt')!.textContent!, d.querySelector('dd')!.textContent!]),
    marks: [...el.querySelectorAll<HTMLElement>('[data-mark]')].map((m) => m.querySelector('.sr-only')?.textContent ?? ''),
    pitcher: pair('投手'), batter: pair('打者'), next: pair('下一棒'), bases: pair('壘上'),
    due: [...el.querySelectorAll('span')].find((x) => x.textContent === '攻守交換後')?.nextElementSibling?.textContent ?? null,
  }
}

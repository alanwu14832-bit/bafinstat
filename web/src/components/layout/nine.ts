/**
 * The pages that wear the 2026-12-24 art direction: nine type sizes (scripts/nine-sizes.ts), an opening that runs from edge to
 * edge under the top bar (`.lead`), white cards close together with 28 px titles. index.css has their rules under `[data-nine]`,
 * which the shell puts on the page. 守備, 賽前近況, 紀錄簿 and 相簿 joined the same day. Adding a page here is the first step.
 */
const PAGES = ['/', '/live', '/batting', '/pitching', '/fielding', '/games', '/players', '/pregame', '/recordbook', '/photos']
// (a game's own page is /games/:id; 投手休息表, /pitching/rest, is a page of its own and is not one of them)
export const wearsNine = (pathname: string) => PAGES.includes(pathname) || pathname.startsWith('/games/')

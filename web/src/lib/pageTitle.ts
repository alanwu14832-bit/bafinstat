/**
 * Each page's own name in the browser's title (2026-12-22, WCAG 2.4.2): every page used to carry the same one, so the
 * tabs, the history, a bookmark and a screen reader could not tell them apart. The shell names the page from the menu
 * (`useRouteTitle`); a page about one game or one player puts that first instead (`usePageTitle`).
 */
import { useEffect } from 'react'
import { TEAM } from '../config/team'

/** 「NTU BaFiN Stats」, after the page's own name; the front page keeps index.html's whole title. */
export const SITE_NAME = `${TEAM.short} Stats`
export const HOME_TITLE = `${SITE_NAME} — ${TEAM.org}數據平台`
export const titleOf = (name: string) => (name ? `${name}｜${SITE_NAME}` : HOME_TITLE)

let route = '', own = ''
const write = () => { document.title = titleOf(own || route) }

export function useRouteTitle(name: string) {
  useEffect(() => { route = name; write() }, [name])
}

/** What this page is about (nothing yet = the page's name from the menu), until it is left. */
export function usePageTitle(name: string | null | undefined) {
  useEffect(() => {
    if (!name) return
    own = name
    write()
    return () => { if (own === name) own = ''; write() }
  }, [name])
}

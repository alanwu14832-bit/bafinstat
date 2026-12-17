/**
 * Which shell the site wears (2026-12-17, the user: 「Ipad也要有APP版，像是手機」) — the same three states as the
 * `app:` / `mid:` / `side:` variants in index.css:
 * app — the phone's shell (bottom tabs, the full menu behind 更多): a phone, and a touch tablet either way up;
 * mid — a narrow window with a mouse (no tabs, no sidebar, the ☰); side — the sidebar.
 */
export const APP_SHELL = '(max-width: 767.98px), (pointer: coarse) and (max-width: 1400px)'
/** no sidebar on the screen: the app shell, or a narrow window — the menu is the drawer */
export const NO_SIDEBAR = `(max-width: 1023.98px), ${APP_SHELL}`
export const noSidebar = () => typeof window !== 'undefined' && !!window.matchMedia?.(NO_SIDEBAR).matches

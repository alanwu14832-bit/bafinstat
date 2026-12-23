/**
 * The site's own service workers: public/sw.js (比賽通知 only), or on a recorder's device sw-offline.js (those and 離線版:
 * offline/worker.js, lib/offline.ts). One registration holds either, and the notifications belong to the registration:
 * never unregister it to change what it does — register the other file over it.
 */
const OURS = /\/sw(-offline)?\.js$/
export const isOurs = (r: Pick<ServiceWorkerRegistration, 'active' | 'waiting' | 'installing'> | null | undefined): boolean =>
  !!r && [r.active, r.waiting, r.installing].some((w) => !!w && OURS.test(w.scriptURL))

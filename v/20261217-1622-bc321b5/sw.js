/*
 * 比賽推播通知 (2026-12-11): this service worker only shows the notifications the send-push function sends (開打、
 * 得分、終場) and opens the page a tap asks for. It has no fetch handler and caches nothing, so the site is always
 * the one on the server (the old practice-reminder worker that cached pages is still removed by main.tsx).
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

const scope = () => self.registration.scope
const here = (path) => {
  try { return new URL(String(path || '').replace(/^\/+/, ''), scope()).href } catch { return scope() }
}

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { title: e.data ? e.data.text() : '' } }
  const title = d.title || '比賽通知'
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '',
    icon: here(d.icon || 'mark-s.png'),
    badge: here(d.icon || 'mark-s.png'),
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: here(d.url || '') },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || scope()
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of open) {
      if (c.url.startsWith(scope()) && 'focus' in c) {
        await c.focus()
        if ('navigate' in c) { try { await c.navigate(url) } catch { /* another origin's page */ } }
        return
      }
    }
    await self.clients.openWindow(url)
  })())
})

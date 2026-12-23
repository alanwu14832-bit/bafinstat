/**
 * A file of another version of the site that is not here (2026-12-23). vercel.json sends only missing files here: one
 * that exists is served before any rewrite. The rule for /assets/ says "keep it for a year", which is right for a file
 * and wrong for "not found": the same name comes back when the site goes back to that version, and a browser that kept
 * the 404 would never ask again. (The Cloudflare sites answer the same way in worker/index.js.)
 */
export function GET() {
  return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
}
export const HEAD = GET

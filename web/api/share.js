/**
 * Link previews on Vercel (share/preview.mjs): vercel.json sends a chat app that reads a game's address here; every
 * browser gets the plain page as before. Whatever goes wrong, the chat app is sent to the front page and shows the
 * site's own preview, as it did for every link.
 */
import { gameIdOf, previewPage } from '../share/preview.mjs'

export async function GET(request) {
  const url = new URL(request.url)
  const read = async (path) => {
    const r = await fetch(new URL(path, url.origin), { signal: AbortSignal.timeout(2500) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r
  }
  try {
    const [html, version] = await Promise.all([read('/index.html').then((r) => r.text()), read('/version.json').then((r) => r.json())])
    // (the rewrite hands the game over as ?game=)
    const address = gameIdOf(url) ? url : `/games?game=${encodeURIComponent(url.searchParams.get('game') ?? '')}`
    const page = await previewPage(html, address, version.supabase)
    return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
  } catch {
    return Response.redirect(new URL('/', url.origin).href, 307)
  }
}
export const HEAD = GET

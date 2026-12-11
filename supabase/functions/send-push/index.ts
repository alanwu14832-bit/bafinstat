// 比賽推播通知 (2026-12-11)：紀錄員記比賽時，網站請這個函式把「開打／得分／終場」推到有開通知的手機和電腦。
//
// 這是 Supabase 的 Edge Function，名字一定要叫 send-push。部署方式（不用裝任何東西）：
//   Supabase → 左邊 Edge Functions → Deploy a new function → Via Editor → 名字填 send-push →
//   把這整個檔案貼進去 → Deploy。
// 再到 Edge Functions → Secrets 加兩個（推播金鑰；在網站「帳號管理」最下面的「推播金鑰」按「產生一組」就有）：
//   VAPID_PUBLIC_KEY   公開金鑰（87 個字）
//   VAPID_PRIVATE_KEY  私密金鑰（43 個字，只放在 Supabase，不要給別人）
// 沒設定前網站照常運作，只是「比賽通知」會說還沒設定好。三個網站各用各的一組金鑰。
//
// 誰能用：問公開金鑰誰都可以（開通知的手機要用它）；送通知只有登入中的紀錄員以上（資料庫的 push_targets 會檢查），
// 同一則通知只送一次（push_claim）。通知的內容只有比分和打席結果，不含任何人的 email。
// 加密照 Web Push 的標準（RFC 8291 aes128gcm、RFC 8292 VAPID），只用 Deno 內建的 WebCrypto，不用外部套件。

import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
/** a value from the request as one plain line, at most `max` characters */
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max) : '')

/* ------------------------------------------------------------------ Web Push (RFC 8291 + RFC 8292) */

const te = new TextEncoder()
export function b64u(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export function unb64u(s: string): Uint8Array {
  const t = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(t)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

/** The server's one-off key for this batch of messages (each message still gets its own salt). */
export interface Sender { pub: Uint8Array; priv: CryptoKey }
export async function newSender(): Promise<Sender> {
  const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  return { pub: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)), priv: k.privateKey }
}

/** The message body for one device: aes128gcm, one record (RFC 8291 section 3.4, RFC 8188). */
export async function encryptPayload(payload: Uint8Array, p256dh: string, authSecret: string, as: Sender, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const ua = unb64u(p256dh), auth = unb64u(authSecret)
  if (ua.length !== 65 || ua[0] !== 4 || auth.length !== 16) throw new Error('bad_subscription_keys')
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.priv, 256))
  const ikm = await hkdf(auth, shared, concat(te.encode('WebPush: info\0'), ua, as.pub), 32)
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(payload, new Uint8Array([2]))))
  const rs = new Uint8Array(4)
  new DataView(rs.buffer).setUint32(0, 4096)
  return concat(salt, rs, new Uint8Array([as.pub.length]), as.pub, sealed)
}

/** The Authorization header for one push service (VAPID, ES256, valid for an hour). */
export async function vapidHeader(endpoint: string, publicKey: string, privateKey: string, subject: string, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const pub = unb64u(publicKey)
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('bad_vapid_public_key')
  const jwk = { kty: 'EC', crv: 'P-256', d: privateKey, x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)), ext: true }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: now + 3600, sub: subject })))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(`${head}.${claims}`)))
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${publicKey}`
}

type Outcome = 'sent' | 'gone' | 'failed'
async function deliver(t: { endpoint: string; p256dh: string; auth: string }, body: Uint8Array, as: Sender, keys: { pub: string; priv: string; sub: string }, ttl: number, topic: string | undefined, auths: Map<string, Promise<string>>): Promise<Outcome> {
  try {
    const origin = new URL(t.endpoint).origin
    if (!auths.has(origin)) auths.set(origin, vapidHeader(t.endpoint, keys.pub, keys.priv, keys.sub))
    const res = await fetch(t.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await auths.get(origin)!,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttl),
        Urgency: 'high',
        ...(topic ? { Topic: topic } : {}),
      },
      body: await encryptPayload(body, t.p256dh, t.auth, as),
    })
    await res.body?.cancel()
    if (res.status === 404 || res.status === 410) return 'gone'
    return res.ok ? 'sent' : 'failed'
  } catch { return 'failed' }
}

/* ------------------------------------------------------------------ the function */

const KINDS: Record<string, { ttl: number }> = { start: { ttl: 3600 }, score: { ttl: 1800 }, end: { ttl: 86400 } }

if (typeof Deno !== 'undefined' && typeof Deno.serve === 'function') Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const pub = (Deno.env.get('VAPID_PUBLIC_KEY') ?? '').trim(), priv = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim()
  if (!/^[A-Za-z0-9_-]{86,88}$/.test(pub) || !/^[A-Za-z0-9_-]{42,44}$/.test(priv)) return json({ error: 'no_push_config' }, 503)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ error: 'bad_request' }, 400) }
  // a device turning notifications on needs the public key: anyone may ask
  if (body.action === 'key') return json({ publicKey: pub })
  if (body.action !== 'send') return json({ error: 'bad_request' }, 400)

  const kind = line(body.kind, 10), key = line(body.key, 160), title = line(body.title, 80), text = line(body.body, 160)
  const url = line(body.url, 200), site = line(body.site, 200), tag = line(body.tag, 80), icon = line(body.icon, 200)
  if (!KINDS[kind] || !/^[\w:.~@+-]+$/.test(key) || !title || !/^\/(?!\/)\S*$/.test(url) || !/^https:\/\/[^\s/]+/.test(site)) return json({ error: 'bad_request' }, 400)

  // the caller, as themselves: push_claim and push_targets refuse anyone below 紀錄員
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const claim = await db.rpc('push_claim', { p_key: `${kind}:${key}` })
  if (claim.error) return json({ error: claim.error.code === '42501' ? 'not_recorder' : 'database', detail: claim.error.message }, claim.error.code === '42501' ? 403 : 500)
  if (claim.data !== true) return json({ duplicate: true, sent: 0 })
  const targets = await db.rpc('push_targets', { p_topic: kind })
  if (targets.error) return json({ error: 'database', detail: targets.error.message }, 500)
  const list = (targets.data ?? []) as Array<{ endpoint: string; p256dh: string; auth: string }>

  const payload = te.encode(JSON.stringify({ title, body: text, url, tag: tag || undefined, icon: /^\/(?!\/)\S*$/.test(icon) ? icon : undefined }))
  const sender = await newSender()
  const keys = { pub, priv, sub: (Deno.env.get('VAPID_SUBJECT') ?? '').trim() || new URL(site).origin }
  // a newer score of the same game replaces an older one still waiting in the push service (Topic: the game's tag,
  // at most 32 URL-safe characters)
  const topic = kind === 'score' && tag ? tag.replace(/[^A-Za-z0-9_-]/g, '').slice(-32) : undefined
  const auths = new Map<string, Promise<string>>()
  const gone: string[] = []
  let sent = 0, failed = 0
  for (let i = 0; i < list.length; i += 25) {
    const batch = list.slice(i, i + 25)
    const out = await Promise.all(batch.map((t) => deliver(t, payload, sender, keys, KINDS[kind].ttl, topic, auths)))
    out.forEach((o, j) => { if (o === 'sent') sent++; else if (o === 'gone') gone.push(batch[j].endpoint); else failed++ })
  }
  if (gone.length) await db.rpc('push_drop', { p_endpoints: gone })
  return json({ sent, failed, gone: gone.length })
})

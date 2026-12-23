/**
 * 比賽推播通知 (2026-12-11): a phone or computer turns notifications on (開打／得分／終場) and the recording page
 * sends them. The device side is public/sw.js (shows them, opens the page on a tap) plus push_subscribe in the
 * database (2026-12-11_push.sql); the sending side is the send-push Edge Function, which only a recorder can use.
 * On an iPhone or iPad the site must first be added to the home screen (iOS 16.4+): Safari itself gets no push.
 */
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { ARCHIVE } from '../config/archive'
import { TEAM, teamAsset } from '../config/team'
import { supabase } from '../data/supabase'
import { NO_NETWORK, isOffline } from './errorText'
import { isOurs } from './serviceWorkers'

export type PushTopic = 'start' | 'score' | 'end'
export const PUSH_TOPICS: Array<{ key: PushTopic; label: string }> = [
  { key: 'start', label: '比賽開打' },
  { key: 'score', label: '每次得分' },
  { key: 'end', label: '比賽終場' },
]
export const ALL_TOPICS: PushTopic[] = PUSH_TOPICS.map((t) => t.key)

const STORE = 'bafin.push.v1'
const SW = 'sw.js'

/** What this device can do. */
export type PushSupport = 'ok' | 'ios-home' | 'unsupported' | 'archive'

export function isIOS(nav: Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> = navigator): boolean {
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
}
export function isStandalone(): boolean {
  return (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || (navigator as Navigator & { standalone?: boolean }).standalone === true
}
export function pushSupport(): PushSupport {
  if (ARCHIVE) return 'archive'
  const has = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (isIOS() && !isStandalone()) return 'ios-home'
  return has ? 'ok' : 'unsupported'
}

export function readTopics(): PushTopic[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { topics?: unknown } | null
    const t = Array.isArray(v?.topics) ? v!.topics.filter((x): x is PushTopic => ALL_TOPICS.includes(x as PushTopic)) : []
    return t.length ? t : null
  } catch { return null }
}
const writeTopics = (t: PushTopic[] | null) => { try { if (t) localStorage.setItem(STORE, JSON.stringify({ topics: t })); else localStorage.removeItem(STORE) } catch { /* storage unavailable */ } }

/** base64url → the bytes PushManager wants for applicationServerKey */
export function keyBytes(b64: string): Uint8Array {
  const t = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)
  const bin = atob(t)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
const b64u = (buf: ArrayBuffer | null): string => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '')

export type PushOff = 'missing' | 'no_push_config' | 'failed' | 'offline'
/** The public key from send-push, or why there is none (no function yet, no keys set yet, the request never got out). */
export async function pushPublicKey(): Promise<{ key: string } | { off: PushOff }> {
  try {
    const { data, error } = await supabase().functions.invoke('send-push', { body: { action: 'key' } })
    if (!error && typeof data?.publicKey === 'string') return { key: data.publicKey }
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response
      if (res.status === 404) return { off: 'missing' }
      const body = await res.json().catch(() => ({})) as { error?: string }
      return { off: body.error === 'no_push_config' ? 'no_push_config' : 'failed' }
    }
    if (error instanceof FunctionsFetchError || isOffline(error)) return { off: 'offline' }
    return { off: error && /not.?found|404/i.test(String(error.message)) ? 'missing' : 'failed' }
  } catch (e) { return { off: isOffline(e) ? 'offline' : 'failed' } }
}
/** Why, for the 管理者 who can set it up (what a reader is told: PUSH_OFF_READER). */
export const PUSH_OFF_TEXT: Record<PushOff, string> = {
  missing: '網站還沒設定好推播：管理者要在 Supabase 加上 send-push 函式。',
  no_push_config: '網站還沒設定好推播：管理者要在 Supabase 放推播金鑰（帳號管理 → 推播金鑰）。',
  failed: '比賽通知還沒設定好（管理者請看「帳號管理 → 推播金鑰」），或暫時連不上，請稍後再試。',
  offline: NO_NETWORK,
}
/** The same for everyone else (2026-12-22: a parent was told to put a key into Supabase). */
export const PUSH_OFF_READER: Record<PushOff, string> = { missing: '通知還沒開放', no_push_config: '通知還沒開放', failed: '現在讀不出來，請稍後再試。', offline: NO_NETWORK }

async function registration(): Promise<ServiceWorkerRegistration> {
  const url = `${import.meta.env.BASE_URL}${SW}`
  const have = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
  // (a recorder's device has the one that also keeps 離線版: it shows notifications too, and stays)
  const reg = have && isOurs(have) ? have : await navigator.serviceWorker.register(url, { scope: import.meta.env.BASE_URL })
  await navigator.serviceWorker.ready
  return reg
}

/** This device's subscription, if notifications are on. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null
  try {
    const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
    return (await reg?.pushManager.getSubscription()) ?? null
  } catch { return null }
}

async function save(sub: PushSubscription, topics: PushTopic[]) {
  const { error } = await supabase().rpc('push_subscribe', {
    p_endpoint: sub.endpoint, p_p256dh: b64u(sub.getKey('p256dh')), p_auth: b64u(sub.getKey('auth')), p_topics: topics,
  })
  if (error) throw new Error(/push_subscribe|function/i.test(error.message) && /not find|does not exist|schema cache/i.test(error.message) ? '資料庫還沒建立推播通知（管理者要先執行 2026-12-11_push.sql）。' : error.message)
}

/** Turn notifications on (or change which ones): asks the phone's permission the first time. 'unanswered': the question
 *  was closed or timed out (Chrome on Android does that by itself), which is no refusal: it can be asked again. */
export async function subscribePush(topics: PushTopic[], publicKey: string): Promise<'on' | 'denied' | 'unanswered'> {
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'unanswered'
  const reg = await registration()
  let sub = await reg.pushManager.getSubscription()
  // a subscription made with another key (the keys were changed in Supabase) cannot receive: make a new one
  const was = sub?.options?.applicationServerKey ? b64u(sub.options.applicationServerKey as ArrayBuffer) : publicKey
  if (sub && was !== publicKey) { await sub.unsubscribe().catch(() => undefined); sub = null }
  if (!sub) {
    try { sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) as BufferSource }) }
    catch { throw new Error('這個瀏覽器現在沒辦法開啟通知（無痕視窗不行），請用一般視窗再試一次。') }
  }
  await save(sub, topics)
  writeTopics(topics)
  return 'on'
}

export async function unsubscribePush(): Promise<void> {
  const sub = await currentSubscription()
  if (sub) {
    await supabase().rpc('push_unsubscribe', { p_endpoint: sub.endpoint })
    await sub.unsubscribe().catch(() => undefined)
  }
  writeTopics(null)
}

/** A local notification that says it works (no server involved). */
export async function showTestNotification(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)
  await reg?.showNotification(`${TEAM.short} 比賽通知已開啟`, { body: '開打、得分和終場會通知你。', icon: teamAsset('mark-s.png'), tag: 'push-on' })
}

/** On opening the site: tell the database this device is still here (and its key, if the browser rotated it). */
export async function refreshPush(): Promise<void> {
  const topics = readTopics()
  if (!topics) return
  const sub = await currentSubscription()
  if (!sub) { writeTopics(null); return }
  await save(sub, topics).catch(() => undefined)
}

/* ------------------------------------------------------------------ sending (the recording page) */

export interface PushMessage { kind: PushTopic; key: string; title: string; body: string; url: string; tag?: string }

/** Send one notification through send-push; never throws (a missed notification must not stop the recording). */
export async function sendPush(m: PushMessage): Promise<{ sent?: number; duplicate?: boolean; error?: string }> {
  if (ARCHIVE) return { error: 'archive' }
  try {
    const { data, error } = await supabase().functions.invoke('send-push', {
      body: { action: 'send', ...m, site: TEAM.siteUrl || location.origin, icon: `/${TEAM.mark === 'mark.png' ? 'mark-s.png' : TEAM.mark}` },
    })
    if (error) {
      const res = error instanceof FunctionsHttpError ? error.context as Response : null
      const body = res ? await res.json().catch(() => ({})) as { error?: string } : {}
      return { error: body.error ?? (res?.status === 404 ? 'missing' : 'failed') }
    }
    return { sent: data?.sent ?? 0, duplicate: !!data?.duplicate }
  } catch { return { error: 'failed' } }
}

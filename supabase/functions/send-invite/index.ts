// 邀請碼自動寄信 (2026-12-09)：帳號管理新增帳號（或重發邀請碼）後，網站把邀請碼寄到那個人的信箱。
//
// 這是 Supabase 的 Edge Function，名字一定要叫 send-invite。部署方式（不用裝任何東西）：
//   Supabase → 左邊 Edge Functions → Deploy a new function → Via Editor → 名字填 send-invite →
//   把這整個檔案貼進去 → Deploy。
// 再到 Edge Functions → Secrets 加兩個（寄件用的 Gmail）：
//   GMAIL_USER          寄件的 Gmail 地址
//   GMAIL_APP_PASSWORD  那個 Gmail 的「應用程式密碼」（Google 帳戶 → 安全性 → 兩步驟驗證 → 應用程式密碼，16 個字母）
// 密碼只放在 Supabase，網站上看不到。沒設定前，網站照常運作，只是不會自動寄（帳號管理會說還沒設定）。
//
// 誰能用：只有登入中的管理者（is_admin()）；只會寄給帳號名單上、還沒啟用的 email；信的內容是固定的。
// Gmail 用 465 埠（Supabase 的函式不能連 25、587 埠）。

import { createClient } from 'jsr:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.16'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE = /^[A-Z0-9]{10}$/
/** a value from the request as one plain line, at most `max` characters */
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max) : '')
const pretty = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`

/** the same words the site's 「複製訊息」 gives (web/src/data/editors.ts inviteMessage) */
function message(team: string, url: string, email: string, role: string, code: string): string {
  return [
    `${team} 數據網站幫你開好帳號了（${role}）。`,
    `1. 打開 ${url}`,
    '2. 點「登入」（手機、iPad：最下面「更多」→「登入」；電腦：左下角「登入」）→ 選「第一次使用」',
    `3. 輸入 email：${email}、邀請碼：${pretty(code)}，再自己設定密碼`,
    '邀請碼 7 天內有效、只能用一次，請不要轉給別人。',
    '',
    `（這封信是 ${team} 數據網站在管理者新增你的帳號時自動寄出的。）`,
  ].join('\n')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const user = Deno.env.get('GMAIL_USER') ?? '', pass = (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '')
  if (!user || !pass) return json({ error: 'no_mail_config' }, 503)

  // the caller, as themselves: only an admin may send, and only to the list their account can read
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  })
  const { data: admin, error: adminError } = await db.rpc('is_admin')
  if (adminError || admin !== true) return json({ error: 'not_admin' }, 403)

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return json({ error: 'bad_request' }, 400) }
  const team = line(body.team, 40), url = line(body.url, 200)
  if (!team || !/^https:\/\/\S+$/.test(url)) return json({ error: 'bad_request' }, 400)
  const invites = Array.isArray(body.invites) ? body.invites.slice(0, 30) : []

  const mailer = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } })
  const results: Array<{ email: string; ok: boolean; error?: string }> = []
  for (const raw of invites) {
    const it = (raw ?? {}) as Record<string, unknown>
    const email = line(it.email, 200).toLowerCase(), code = line(it.code, 20).replace(/-/g, '').toUpperCase(), role = line(it.role, 20) || '成員'
    if (!EMAIL.test(email) || !CODE.test(code)) { results.push({ email, ok: false, error: '資料不完整' }); continue }
    const { data: row, error } = await db.from('editors').select('email, user_id').eq('email', email).maybeSingle()
    if (error) { results.push({ email, ok: false, error: '讀不到帳號名單' }); continue }
    if (!row) { results.push({ email, ok: false, error: '不在帳號名單' }); continue }
    if (row.user_id) { results.push({ email, ok: false, error: '已經啟用了' }); continue }
    try {
      await mailer.sendMail({ from: { name: `${team} 數據網站`, address: user }, to: email, subject: `${team} 數據網站：你的邀請碼`, text: message(team, url, email, role, code) })
      results.push({ email, ok: true })
    } catch (e) {
      const err = e as { code?: string; responseCode?: number; message?: string }
      // a wrong Gmail or app password fails every letter the same way: say so once
      if (err.code === 'EAUTH' || err.responseCode === 535) return json({ error: 'mail_login', results }, 502)
      results.push({ email, ok: false, error: '寄送失敗' })
    }
  }
  return json({ results })
})

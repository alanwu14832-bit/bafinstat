import { useEffect, useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import { Button } from './Button'
import { Card } from './Card'
import { PUSH_OFF_TEXT, pushPublicKey, type PushOff } from '../../lib/push'

const b64u = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** A VAPID key pair made on this device (ECDSA P-256): the public key as 65 raw bytes, the private one as its d. */
export async function makePushKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey))
  const jwk = await crypto.subtle.exportKey('jwk', k.privateKey)
  return { publicKey: b64u(pub), privateKey: jwk.d ?? '' }
}

/**
 * 帳號管理 → 推播金鑰 (2026-12-11): whether 比賽通知 is set up, and a key pair to paste into Supabase's Edge
 * Function secrets. The pair is made here in the browser and never sent anywhere; the private key goes only into
 * Supabase (VAPID_PRIVATE_KEY).
 */
export function PushKeysCard({ className }: { className?: string }) {
  const [state, setState] = useState<{ key: string } | { off: PushOff } | null>(null)
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string } | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  useEffect(() => { void pushPublicKey().then(setState) }, [])
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what) } catch { setCopied(null) }
  }
  const ready = state && 'key' in state
  return (
    <Card className={className} title="推播金鑰" subtitle="即時比分的「比賽通知」要用。金鑰在這台裝置產生，不會傳到網站；私密金鑰只放進 Supabase。">
      <div className="flex flex-col gap-3 text-[13px] text-ink">
        {!state && <p className="text-ink-2">檢查中…</p>}
        {ready && <p className="text-good-text">已設定好：球員可以在「即時比分」開啟比賽通知。</p>}
        {state && 'off' in state && <p className="text-ink-2">{PUSH_OFF_TEXT[state.off]}</p>}
        {!ready && state && (
          <ol className="list-decimal pl-5 flex flex-col gap-1 text-ink-2 leading-relaxed">
            <li>Supabase → SQL Editor 執行 <code className="text-ink">supabase/migrations/2026-12-11_push.sql</code>。</li>
            <li>Supabase → Edge Functions → Deploy a new function → Via Editor，名字填 <code className="text-ink">send-push</code>，貼上 <code className="text-ink">supabase/functions/send-push/index.ts</code> → Deploy。</li>
            <li>按下面的「產生一組」。</li>
            <li>Edge Functions → Secrets，新增 <code className="text-ink">VAPID_PUBLIC_KEY</code> 和 <code className="text-ink">VAPID_PRIVATE_KEY</code>，各貼上對應的值 → Save。</li>
            <li>回到這頁重新整理，這裡會寫「已設定好」。</li>
          </ol>
        )}
        <div><Button variant={ready ? 'ghost' : 'outline'} size="sm" icon={<KeyRound />} onClick={() => void makePushKeys().then((k) => { setKeys(k); setCopied(null) })}>產生一組</Button></div>
        {ready && keys && <p className="text-warning-text">已經設定過了：換成新的金鑰後，每個人要在「比賽通知」重新按一次「開啟通知」。</p>}
        {keys && (
          <dl className="flex flex-col gap-2">
            {([['VAPID_PUBLIC_KEY', keys.publicKey], ['VAPID_PRIVATE_KEY', keys.privateKey]] as const).map(([name, value]) => (
              <div key={name} className="flex flex-col gap-1">
                <dt className="font-semibold">{name}</dt>
                <dd className="flex items-start gap-2">
                  <code className="min-w-0 flex-1 break-all rounded-[var(--radius-sm)] bg-surface-2 px-2 py-1.5 text-[12px] select-all">{value}</code>
                  <Button variant="ghost" size="sm" icon={<Copy />} onClick={() => void copy(name, value)} aria-label={`複製 ${name}`}>{copied === name ? '已複製' : '複製'}</Button>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Card>
  )
}

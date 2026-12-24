import { useEffect, useState } from 'react'
import { Bell, BellRing } from 'lucide-react'
import { Button } from './Button'
import { BarButton } from '../layout/BarActions'
import { Sheet } from './Sheet'
import { cx } from '../../lib/format'
import { errorText } from '../../lib/errorText'
import { useAccess } from '../../hooks/useAccess'
import { useDataStore } from '../../store/data'
import {
  ALL_TOPICS, PUSH_OFF_READER, PUSH_OFF_TEXT, PUSH_TOPICS, currentSubscription, pushPublicKey, pushSupport, readTopics, showTestNotification,
  subscribePush, unsubscribePush, type PushOff, type PushTopic,
} from '../../lib/push'

/**
 * 比賽通知 (2026-12-11): the button on 即時比分 and the sheet behind it. A device turns notifications on for 開打 /
 * 得分 / 終場 (lib/push.ts). On an iPhone in Safari it first says how to add the site to the home screen (iOS gives
 * push only to a site opened from there). The site's key comes first (2026-12-22): where there is none the sheet only
 * says 「通知還沒開放」, before any step or tick (a 管理者 reads what to do in Supabase).
 */
export function PushButton({ className, bar = false }: { className?: string; /** in the top bar: plain, the word only where there is room */ bar?: boolean }) {
  const support = pushSupport()
  const cloud = useDataStore((s) => s.cloud.configured)
  const [open, setOpen] = useState(false)
  const [on, setOn] = useState(false)
  useEffect(() => { if (support === 'ok' && cloud) void currentSubscription().then((s) => setOn(!!s && !!readTopics())) }, [support, cloud, open])
  // (without Supabase there is nobody to send them: a local copy of the site has no notifications)
  if (support === 'archive' || !cloud) return null
  return (
    <>
      {bar ? <BarButton icon={on ? <BellRing /> : <Bell />} label={on ? '通知已開啟' : '比賽通知'} onClick={() => setOpen(true)} popup className={className} /> : (
        <Button variant="outline" size="sm" icon={on ? <BellRing /> : <Bell />} onClick={() => setOpen(true)} className={className} aria-haspopup="dialog">
          {on ? '通知已開啟' : '比賽通知'}
        </Button>
      )}
      <PushSheet open={open} onClose={() => setOpen(false)} onChange={setOn} />
    </>
  )
}

type Step = 'loading' | 'ready' | 'denied' | 'busy'

function PushSheet({ open, onClose, onChange }: { open: boolean; onClose: () => void; onChange: (on: boolean) => void }) {
  const support = pushSupport()
  const admin = useAccess().level >= 3
  const [step, setStep] = useState<Step>('loading')
  const [key, setKey] = useState<string | null>(null)
  const [off, setOff] = useState<PushOff | null>(null)
  const [on, setOn] = useState(false)
  const [topics, setTopics] = useState<PushTopic[]>(() => readTopics() ?? ALL_TOPICS)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let live = true
    setMsg(null); setStep('loading')
    void Promise.all([pushPublicKey(), currentSubscription()]).then(([k, sub]) => {
      if (!live) return
      if ('key' in k) { setKey(k.key); setOff(null) } else { setKey(null); setOff(k.off) }
      const saved = readTopics()
      setOn(!!sub && !!saved)
      if (saved) setTopics(saved)
      setStep(support === 'ok' && Notification.permission === 'denied' ? 'denied' : 'ready')
    })
    return () => { live = false }
  }, [open, support])

  const toggle = (t: PushTopic) => setTopics((was) => (was.includes(t) ? was.filter((x) => x !== t) : ALL_TOPICS.filter((x) => x === t || was.includes(x))))

  const turnOn = async () => {
    if (!key || !topics.length) return
    setStep('busy'); setMsg(null)
    try {
      const r = await subscribePush(topics, key)
      if (r === 'denied') { setStep('denied'); return }
      if (r === 'unanswered') { setStep('ready'); setMsg('還沒允許通知，再按一次。'); return }
      const first = !on
      setOn(true); onChange(true); setStep('ready')
      setMsg(first ? '已開啟。' : '已更新。')
      if (first) await showTestNotification().catch(() => undefined)
    } catch (e) { setStep('ready'); setMsg(errorText(e)) }
  }
  const turnOff = async () => {
    setStep('busy'); setMsg(null)
    try { await unsubscribePush(); setOn(false); onChange(false); setMsg('已關閉。') }
    catch (e) { setMsg(errorText(e)) }
    setStep('ready')
  }

  return (
    <Sheet open={open} onClose={onClose} ariaLabel="比賽通知" side="bottom" desktopFrom="sm" panelClassName="sm:max-w-md max-h-[90vh]">
      <div className="p-5 flex flex-col gap-4 text-[14px] text-ink">
        <div className="text-[16px] font-semibold">比賽通知</div>

        {step === 'loading' && <p className="text-ink-2">讀取中…</p>}
        {step !== 'loading' && off && <p className="text-ink-2" role="status">{(admin ? PUSH_OFF_TEXT : PUSH_OFF_READER)[off]}</p>}

        {support === 'ios-home' && key && (
          <div className="flex flex-col gap-2">
            <p>iPhone、iPad 要先把網站加到主畫面，才收得到通知（iOS 16.4 以上）：</p>
            <ol className="list-decimal pl-5 flex flex-col gap-1 text-ink-2">
              <li>在 Safari 按下方的「分享」按鈕</li>
              <li>選「加入主畫面」→「加入」</li>
              <li>從主畫面的圖示打開網站，再到「即時比分」按「比賽通知」</li>
            </ol>
          </div>
        )}
        {support === 'unsupported' && key && <p className="text-ink-2">這個瀏覽器收不到通知。請換 Chrome、Edge、Firefox，或 iPhone 加到主畫面後再開。</p>}

        {support === 'ok' && step === 'denied' && key && (
          <p className="text-critical-text" role="alert">通知被這台裝置擋住了。請到手機或瀏覽器的設定，把這個網站的「通知」改成允許，再回來按一次。</p>
        )}
        {support === 'ok' && step !== 'loading' && step !== 'denied' && key && (
          <>
            <fieldset className="flex flex-col gap-1">
              <legend className="text-[13px] text-ink-2 mb-1">要通知的事</legend>
              {PUSH_TOPICS.map((t) => (
                <label key={t.key} className="tap-44 flex items-center gap-2.5 py-1.5 cursor-pointer">
                  <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={topics.includes(t.key)} onChange={() => toggle(t.key)} disabled={step === 'busy'} />
                  {t.label}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => void turnOn()} disabled={step === 'busy' || !topics.length}>{on ? '更新' : '開啟通知'}</Button>
              {on && <Button variant="ghost" onClick={() => void turnOff()} disabled={step === 'busy'}>關閉通知</Button>}
            </div>
            {!topics.length && <p className="text-[13px] text-ink-2">至少選一項。</p>}
          </>
        )}
        {msg && <p className={cx('text-[13px]', /^已/.test(msg) ? 'text-good-text' : 'text-critical-text')} role="status">{msg}</p>}
      </div>
    </Sheet>
  )
}

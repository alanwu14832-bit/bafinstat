/**
 * IG 貼紙 (lib/storySticker): the card's numbers on a transparent ground, copied and pasted into an Instagram story
 * over the reader's own photo or video. The preview sits on a checkerboard so the transparent part can be seen.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardCopy, Download, Share2 } from 'lucide-react'
import { Button } from '../Button'
import { Chip, Field, Group } from './controls'
import type { StoryCard } from '../../../data/storyCard'
import { canCopyImage, canShareFile, canvasBlob, copyImage, downloadBlob, shareBlob } from '../../../lib/storyImage'
import { drawSticker, readSticker, STICKER_KIND_LABEL, STICKER_TONE_LABEL, STICKER_TONES, stickerFor, stickerKinds, type StickerLook } from '../../../lib/storySticker'

const KEY = 'bafin.story.sticker.v1'
const load = (): StickerLook => { try { return readSticker(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { return readSticker(null) } }
const CHECKER = 'repeating-conic-gradient(#8a8f98 0% 25%, #5d626b 0% 50%) 50% / 24px 24px'

export function StickerPanel({ card, accent, font, mark, fileName }: { card: StoryCard; accent: string; font: string; mark: HTMLImageElement | null; fileName: string }) {
  const [look, setLook] = useState<StickerLook>(load)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = useRef<HTMLCanvasElement>(null)
  const kinds = useMemo(() => stickerKinds(card), [card])
  const shown = stickerFor(card, look)
  const copyable = useMemo(() => canCopyImage(), [])
  const shareable = useMemo(() => canShareFile(), [])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(look)) } catch { /* private mode */ } }, [look])
  useEffect(() => { if (preview.current) drawSticker(preview.current, card, shown, { accent, font, mark }) }, [card, shown.kind, shown.tone, accent, font, mark]) // eslint-disable-line react-hooks/exhaustive-deps
  // (always a PNG: a JPG has no transparent ground)
  const render = (): Promise<Blob | null> => { const c = document.createElement('canvas'); return drawSticker(c, card, shown, { accent, font, mark }) ? canvasBlob(c, 'png') : Promise.resolve(null) }
  const copy = async () => {
    setNote('')
    // (made inside the tap: Safari only lets a write that starts there)
    const ok = await copyImage(render())
    setNote(ok ? '貼紙已複製。到 Instagram 限時動態拍照或錄影，再貼上。' : '這個瀏覽器沒辦法複製圖片，改用「下載貼紙」，到 IG 限動的貼圖裡選相簿的這張圖。')
  }
  const out = async (how: 'share' | 'download') => {
    setBusy(true); setNote('')
    try {
      const blob = await render()
      if (!blob) { setNote('這台裝置做不出圖片，換個瀏覽器試試。'); return }
      if (how === 'share' && (await shareBlob(blob, fileName)) !== 'failed') return
      downloadBlob(blob, fileName)
      setNote('貼紙已下載。在 IG 限動的貼圖裡選「相簿」，挑這張圖就會疊上去。')
    } finally { setBusy(false) }
  }
  if (!kinds.length) return <p className="text-[13px] text-muted">這張卡還沒有可以做成貼紙的數字。</p>
  return (
    <Group title="IG 貼紙" note="只有數據、背景透明。照片或影片在 Instagram 裡拍，貼紙疊在上面，可以拖、縮放。">
      <div className="rounded-[10px] p-4 flex items-center justify-center" style={{ background: CHECKER }}>
        <canvas ref={preview} role="img" aria-label={`貼紙預覽：${card.name}，${STICKER_KIND_LABEL[shown.kind]}`} className="w-full max-w-[420px] h-auto" />
      </div>
      <Field label="樣式">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="貼紙樣式">
          {kinds.map((k) => <Chip key={k} on={shown.kind === k} onClick={() => setLook({ ...look, kind: k })}>{STICKER_KIND_LABEL[k]}</Chip>)}
        </div>
      </Field>
      <Field label="顏色">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="貼紙顏色">
          {STICKER_TONES.map((t) => <Chip key={t} on={shown.tone === t} onClick={() => setLook({ ...look, tone: t })}>{STICKER_TONE_LABEL[t]}</Chip>)}
        </div>
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        {copyable && <Button variant="primary" icon={<ClipboardCopy />} disabled={busy} onClick={() => void copy()}>複製貼紙</Button>}
        <Button variant={copyable ? 'outline' : 'primary'} icon={<Download />} disabled={busy} onClick={() => void out('download')}>下載貼紙</Button>
        {shareable && <Button variant="outline" icon={<Share2 />} disabled={busy} onClick={() => void out('share')}>分享貼紙</Button>}
      </div>
      <ol className="list-decimal pl-5 text-[12px] text-ink-2 flex flex-col gap-0.5">
        <li>按「複製貼紙」</li>
        <li>打開 Instagram，新增限時動態，拍照或錄影</li>
        <li>點「Aa」文字，長按輸入的地方選「貼上」</li>
        <li>貼紙出現後拖到想放的位置，兩指縮放</li>
      </ol>
      {note && <p className="text-[12px] text-ink-2" role="status">{note}</p>}
    </Group>
  )
}

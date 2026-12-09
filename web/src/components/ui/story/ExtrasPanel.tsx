/**
 * 加字與貼紙: the reader's own 文字方塊, the 貼紙 (隊徽, 比分牌, 日期, 標章, drawn icons) and, from batch 2, 數據圖形 —
 * add one, pick one (here or on the card), then size, turn, fade, colour it.
 */
import { AlignCenter, AlignLeft, AlignRight, Copy, Crosshair, Plus, Trash2, Type } from 'lucide-react'
import { Button } from '../Button'
import { cx } from '../../../lib/format'
import {
  BADGE_LOOK_LABEL, BADGE_MAX, BADGES, EXTRA_SCALE_MAX, EXTRA_SCALE_MIN, EXTRA_TEXT_MAX, EXTRAS_MAX, STICKER_LABEL,
  type BadgeLook, type Extra, type GraphicName, type StickerName, type TextAlign,
} from '../../../lib/storyExtras'
import { Check, Chip, Field, Group, Range, Swatches } from './controls'

export interface GraphicOption { name: GraphicName; label: string }
export interface ExtrasPanelProps {
  extras: Extra[]
  selected: string | null
  onSelect: (id: string | null) => void
  onAddText: () => void
  onAddSticker: (name: StickerName, label?: string) => void
  onAddGraphic: (name: GraphicName) => void
  onChange: (id: string, patch: Partial<Extra>) => void
  onRemove: (id: string) => void
  onDuplicate: (id: string) => void
  onCentre: (id: string, axis: 'x' | 'y') => void
  /** which stickers this card can draw (隊徽 needs the mark, 比分牌 a game) */
  stickers: StickerName[]
  graphics: GraphicOption[]
  colors: string[]
  ink: string
}

const ICONS: StickerName[] = ['ball', 'star', 'crown', 'bolt', 'flame', 'heart']
export const extraLabel = (e: Extra, graphics: GraphicOption[] = []) =>
  e.kind === 'text' ? `文字「${(e.text.split('\n')[0] || ' ').slice(0, 10)}」` : e.kind === 'graphic' ? graphics.find((g) => g.name === e.name)?.label ?? '數據圖形' : e.name === 'badge' ? `標章「${e.label || 'MVP'}」` : STICKER_LABEL[e.name]

export function ExtrasPanel(p: ExtrasPanelProps) {
  const sel = p.extras.find((e) => e.id === p.selected) ?? null
  const full = p.extras.length >= EXTRAS_MAX
  const set = (patch: Partial<Extra>) => sel && p.onChange(sel.id, patch)
  const deg = (v: number) => `${Math.round(v)}°`
  return (
    <div className="flex flex-col gap-4">
      <Group title="加上去" note={full ? `最多 ${EXTRAS_MAX} 個，先拿掉一些再加。` : undefined}>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="primary" icon={<Type />} disabled={full} onClick={p.onAddText}>文字方塊</Button>
          {p.stickers.filter((n) => n === 'logo' || n === 'score' || n === 'date').map((n) => (
            <Button key={n} size="sm" variant="outline" icon={<Plus />} disabled={full} onClick={() => p.onAddSticker(n)}>{STICKER_LABEL[n]}</Button>
          ))}
        </div>
        <Field label="圖示">
          <div className="flex flex-wrap gap-1.5">
            {ICONS.map((n) => <Chip key={n} on={false} disabled={full} onClick={() => p.onAddSticker(n)} label={`加上${STICKER_LABEL[n]}`}>{STICKER_LABEL[n]}</Chip>)}
          </div>
        </Field>
        <Field label="標章">
          <div className="flex flex-wrap gap-1.5">
            {BADGES.map((b) => <Chip key={b} on={false} disabled={full} onClick={() => p.onAddSticker('badge', b)} label={`加上標章 ${b}`}>{b}</Chip>)}
          </div>
        </Field>
        {p.graphics.length > 0 && (
          <Field label="數據圖形（從紀錄畫）">
            <div className="flex flex-wrap gap-1.5">
              {p.graphics.map((g) => <Chip key={g.name} on={false} disabled={full} onClick={() => p.onAddGraphic(g.name)} label={`加上${g.label}`}>{g.label}</Chip>)}
            </div>
          </Field>
        )}
      </Group>

      {p.extras.length > 0 && (
        <Field label="已經加上的（點一下選取，也可以直接在預覽圖上點）">
          <div className="flex flex-wrap gap-1.5">
            {p.extras.map((e) => <Chip key={e.id} on={e.id === p.selected} onClick={() => p.onSelect(e.id === p.selected ? null : e.id)}>{extraLabel(e, p.graphics)}</Chip>)}
          </div>
        </Field>
      )}

      {sel && (
        <Group title={extraLabel(sel, p.graphics)} actions={<>
          <Button size="sm" variant="ghost" icon={<Copy />} disabled={full} onClick={() => p.onDuplicate(sel.id)}>複製</Button>
          <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={() => p.onRemove(sel.id)}>拿掉</Button>
        </>}>
          {sel.kind === 'text' && <>
            <div className="flex flex-col gap-1">
              <label htmlFor="story-extra-text" className="text-[12px] text-muted">文字（可以換行）</label>
              <textarea id="story-extra-text" rows={2} maxLength={EXTRA_TEXT_MAX} value={sel.text} onChange={(ev) => set({ text: ev.target.value })}
                className="w-full rounded-[10px] bg-surface-3/60 border border-transparent px-3 py-2 text-[14px] text-ink resize-none focus:bg-surface focus:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] focus:outline-none" />
            </div>
            <Range label="字級" value={sel.size} min={20} max={260} step={1} onChange={(v) => set({ size: v })} format={(v) => `${Math.round(v)}`} />
            <div className="flex flex-wrap items-center gap-3">
              <Check label="粗體" checked={sel.bold} onChange={(v) => set({ bold: v })} />
              <Check label="陰影" checked={sel.shadow} onChange={(v) => set({ shadow: v })} />
              <div className="inline-flex rounded-[8px] border border-border-strong overflow-hidden" role="group" aria-label="對齊">
                {([['left', AlignLeft, '靠左'], ['center', AlignCenter, '置中'], ['right', AlignRight, '靠右']] as Array<[TextAlign, typeof AlignLeft, string]>).map(([a, Icon, label]) => (
                  <button key={a} type="button" aria-label={label} aria-pressed={sel.align === a} onClick={() => set({ align: a })}
                    className={cx('size-9 pointer-fine:size-8 grid place-items-center cursor-pointer', sel.align === a ? 'bg-ink text-bg' : 'text-ink-2 hover:text-ink')}><Icon className="size-4" /></button>
                ))}
              </div>
            </div>
            <Swatches label="文字顏色" value={sel.color} colors={['#ffffff', '#141517', ...p.colors]} none="預設" fallback={p.ink} onChange={(v) => set({ color: v })} />
            <Swatches label="外框" value={sel.outline} colors={['#141517', '#ffffff', ...p.colors]} none="無" fallback="#141517" onChange={(v) => set({ outline: v })} />
            <Swatches label="底色塊" value={sel.box} colors={['#141517', '#ffffff', ...p.colors]} none="無" fallback="#ffffff" onChange={(v) => set({ box: v })} />
          </>}
          {sel.kind === 'sticker' && sel.name === 'badge' && <>
            <div className="flex flex-col gap-1">
              <label htmlFor="story-badge" className="text-[12px] text-muted">標章文字</label>
              <input id="story-badge" maxLength={BADGE_MAX} value={sel.label} placeholder="MVP" onChange={(ev) => set({ label: ev.target.value })}
                className="w-full h-10 rounded-[10px] bg-surface-3/60 border border-transparent px-3 text-[14px] text-ink focus:bg-surface focus:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] focus:outline-none" />
            </div>
            <Field label="樣式">
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(BADGE_LOOK_LABEL) as BadgeLook[]).map((l) => <Chip key={l} on={sel.look === l} onClick={() => set({ look: l })}>{BADGE_LOOK_LABEL[l]}</Chip>)}
              </div>
            </Field>
          </>}
          {sel.kind !== 'text' && !(sel.kind === 'sticker' && (sel.name === 'logo' || sel.name === 'date')) && (
            <Swatches label="顏色" value={sel.color} colors={['#ffffff', '#141517', ...p.colors]} none="主色" fallback={p.colors[0] ?? '#ffffff'} onChange={(v) => set({ color: v })} />
          )}
          <Range label="大小" value={sel.scale} min={EXTRA_SCALE_MIN} max={EXTRA_SCALE_MAX} step={0.01} onChange={(v) => set({ scale: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Range label="旋轉" value={sel.rot} min={-180} max={180} step={1} onChange={(v) => set({ rot: v })} format={deg} />
          <Range label="透明" value={sel.opacity} min={0.1} max={1} step={0.01} onChange={(v) => set({ opacity: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" icon={<Crosshair />} onClick={() => p.onCentre(sel.id, 'x')}>左右置中</Button>
            <Button size="sm" variant="ghost" icon={<Crosshair />} onClick={() => p.onCentre(sel.id, 'y')}>上下置中</Button>
            {sel.rot !== 0 && <Button size="sm" variant="ghost" onClick={() => set({ rot: 0 })}>轉正</Button>}
          </div>
        </Group>
      )}
    </div>
  )
}

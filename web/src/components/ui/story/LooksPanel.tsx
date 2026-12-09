/**
 * 我的範本: the look on the card (版型, 尺寸, 配色, 字型, 文字位置, 加上去的字與貼紙 — never the photos) saved on this
 * device under a name, put back with one tap, and passed to a teammate as a code they paste here.
 */
import { useState } from 'react'
import { Check as CheckIcon, ClipboardCopy, Download, Pencil, Save, Trash2 } from 'lucide-react'
import { Button } from '../Button'
import { LOOK_NAME_MAX, LOOKS_MAX, type SavedLook } from '../../../lib/storyKit'
import { Group, IconBtn } from './controls'

export interface LooksPanelProps<T> {
  looks: Array<SavedLook<T>>
  onSave: (name: string) => void
  onApply: (look: SavedLook<T>) => void
  onRename: (id: string, name: string) => void
  onRemove: (id: string) => void
  /** the code of a saved look, or of the card's look when id is null */
  codeOf: (id: string | null) => string
  /** reads a pasted code: true when it was a look and is now on the card */
  onImport: (code: string) => boolean
}

const INPUT = 'w-full h-10 rounded-[10px] bg-surface-3/60 border border-transparent px-3 text-[14px] text-ink focus:bg-surface focus:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] focus:outline-none'

export function LooksPanel<T>(p: LooksPanelProps<T>) {
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [paste, setPaste] = useState('')
  const [note, setNote] = useState('')
  const copy = (id: string | null) => {
    const code = p.codeOf(id)
    const done = () => setNote('範本碼已複製：貼給隊友，他在這裡貼上就能套用一樣的樣式（照片不會跟著過去）。')
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(code).then(done, () => { setPaste(code); setNote('沒辦法自動複製：範本碼放在下面的框裡，自己選取複製。') })
    else { setPaste(code); setNote('沒辦法自動複製：範本碼放在下面的框裡，自己選取複製。') }
  }
  const full = p.looks.length >= LOOKS_MAX
  return (
    <div className="flex flex-col gap-4">
      <Group title="存成範本" note="存版型、尺寸、配色、字型、文字位置和加上去的字與貼紙；照片不會存。只存在這台裝置。">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (full) return; p.onSave(name.trim() || `範本 ${p.looks.length + 1}`); setName(''); setNote('已存成範本。') }}>
          <input aria-label="範本名稱" maxLength={LOOK_NAME_MAX} value={name} placeholder={`範本 ${p.looks.length + 1}`} onChange={(e) => setName(e.target.value)} className={INPUT} />
          <Button type="submit" size="sm" variant="primary" icon={<Save />} disabled={full}>存</Button>
        </form>
        {full && <p className="text-[11.5px] text-muted">最多存 {LOOKS_MAX} 個，先刪掉一些。</p>}
      </Group>

      {p.looks.length > 0 && (
        <ul className="flex flex-col rounded-[12px] border border-border divide-y divide-[var(--border)]" aria-label="我的範本">
          {p.looks.map((l) => (
            <li key={l.id} className="flex items-center gap-1 pl-3 pr-1 min-h-12">
              {editing?.id === l.id ? (
                <form className="flex-1 flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); p.onRename(l.id, editing.name.trim() || l.name); setEditing(null) }}>
                  <input aria-label="新的範本名稱" autoFocus maxLength={LOOK_NAME_MAX} value={editing.name} onChange={(e) => setEditing({ id: l.id, name: e.target.value })} className={INPUT} />
                  <IconBtn label="改好了" onClick={() => { p.onRename(l.id, editing.name.trim() || l.name); setEditing(null) }}><CheckIcon className="size-4" /></IconBtn>
                </form>
              ) : <>
                <button type="button" onClick={() => { p.onApply(l); setNote(`已套用「${l.name}」。`) }} className="flex-1 min-w-0 text-left cursor-pointer py-2">
                  <span className="block text-[13px] text-ink truncate">{l.name}</span>
                  {l.at && <span className="block text-[11px] text-muted tnum">{l.at.slice(0, 10).replaceAll('-', '/')}</span>}
                </button>
                <Button size="sm" variant="outline" onClick={() => { p.onApply(l); setNote(`已套用「${l.name}」。`) }}>套用</Button>
                <IconBtn label={`複製「${l.name}」的範本碼`} onClick={() => copy(l.id)}><ClipboardCopy className="size-4" /></IconBtn>
                <IconBtn label={`改「${l.name}」的名稱`} onClick={() => setEditing({ id: l.id, name: l.name })}><Pencil className="size-4" /></IconBtn>
                <IconBtn label={`刪掉「${l.name}」`} onClick={() => { if (window.confirm(`刪掉範本「${l.name}」？`)) p.onRemove(l.id) }}><Trash2 className="size-4" /></IconBtn>
              </>}
            </li>
          ))}
        </ul>
      )}

      <Group title="分享給隊友" note="複製範本碼貼到 LINE；收到的人貼在下面，按「套用範本碼」。">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={<ClipboardCopy />} onClick={() => copy(null)}>複製現在樣式的範本碼</Button>
        </div>
        <textarea aria-label="貼上範本碼" rows={2} value={paste} placeholder="STORY1.…" onChange={(e) => setPaste(e.target.value)}
          className="w-full rounded-[10px] bg-surface-3/60 border border-transparent px-3 py-2 text-[12px] text-ink resize-none break-all focus:bg-surface focus:border-[color-mix(in_srgb,var(--ink)_30%,transparent)] focus:outline-none" />
        <Button size="sm" variant="primary" icon={<Download />} className="self-start" disabled={!paste.trim()}
          onClick={() => setNote(p.onImport(paste) ? '已套用範本碼。想留著的話，在上面「存成範本」。' : '這不是範本碼：要從「STORY1.」開頭整段貼上。')}>套用範本碼</Button>
      </Group>
      {note && <p className="text-[12px] text-ink-2" role="status">{note}</p>}
    </div>
  )
}

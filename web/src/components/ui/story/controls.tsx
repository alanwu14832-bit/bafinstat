/** The small controls of the 限時動態 editor's panels (one look for all of them). */
import type { ReactNode } from 'react'
import { cx } from '../../../lib/format'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex flex-col gap-1.5"><span className="text-[12px] text-muted">{label}</span>{children}</div>
}
export function Group({ title, note, children, actions }: { title: string; note?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 rounded-[12px] border border-border p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><div className="text-[13px] font-semibold text-ink">{title}</div>{note && <p className="text-[11.5px] text-muted mt-0.5">{note}</p>}</div>
        {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
      </div>
      {children}
    </section>
  )
}
export function Chip({ on, dim, onClick, children, label, disabled }: { on: boolean; dim?: boolean; onClick: () => void; children: ReactNode; label?: string; disabled?: boolean }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} disabled={disabled} onClick={onClick}
      className={cx('h-9 px-3 rounded-full border text-[13px] cursor-pointer pointer-fine:h-8 inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed', on ? 'bg-ink text-bg border-ink' : 'border-border-strong text-ink-2 hover:text-ink', dim && 'line-through', dim && !on && 'opacity-60')}>
      {children}
    </button>
  )
}
export function Range({ label, value, min, max, step, onChange, format, wide }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format?: (v: number) => string; wide?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-[12px] text-muted">
      <span className={cx('shrink-0', wide ? 'w-14' : 'w-8')}>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 min-w-0 accent-[var(--accent)]" />
      {format && <span className="w-11 text-right tnum text-ink-2">{format(value)}</span>}
    </label>
  )
}
export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-[13px] text-ink cursor-pointer min-h-9 pointer-fine:min-h-0">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--accent)]" />{label}
    </label>
  )
}
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12px] text-muted">{label}
      <span className="flex items-center gap-2 h-10 px-2 rounded-[10px] border border-border-strong">
        <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="size-7 rounded cursor-pointer bg-transparent" />
        <span className="tnum text-ink-2 text-[12px] uppercase">{value}</span>
      </span>
    </label>
  )
}
export function IconBtn({ label, disabled, onClick, children, className }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className={cx('size-10 pointer-fine:size-8 inline-flex items-center justify-center rounded-[8px] text-ink-2 hover:bg-surface-2 hover:text-ink cursor-pointer disabled:opacity-30 disabled:cursor-default', className)}>
      {children}
    </button>
  )
}
/**
 * A row of colour dots, then 自選. `none` names the empty choice ('' : 預設 / 無) when the field may be left empty.
 */
export function Swatches({ label, value, colors, onChange, none, fallback }: { label: string; value: string; colors: string[]; onChange: (v: string) => void; none?: string; fallback: string }) {
  const list = [...(none ? [''] : []), ...colors.filter((c, i, a) => c && a.indexOf(c) === i)]
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={label}>
      <span className="text-[12px] text-muted">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">
        {list.map((c) => (
          <button key={c || 'none'} type="button" aria-label={c ? `${label} ${c}` : `${label}：${none}`} aria-pressed={value === c} onClick={() => onChange(c)}
            className={cx('size-8 rounded-full border cursor-pointer grid place-items-center text-[10px] text-ink-2', value === c ? 'ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--surface)]' : 'border-border-strong')}
            style={c ? { background: c } : undefined}>{c ? '' : none}</button>
        ))}
        <label className="inline-flex items-center gap-1.5 text-[12px] text-ink-2 ml-1">自選
          <input type="color" aria-label={`${label}（自選）`} value={value || fallback} onChange={(e) => onChange(e.target.value)} className="size-8 rounded cursor-pointer bg-transparent" />
        </label>
      </div>
    </div>
  )
}

/**
 * The card's faces, picked by sight (2026-12-13, with the longer list in lib/fontCatalog): each choice shows a sample in its
 * own face — the player's name for 中文, figures for 英文數字 — grouped by look. A face kept as a file (王漢宗) shows its
 * sample once it has been picked (it is a few MB); the Google ones fetch only the sample's characters.
 */
import { useEffect } from 'react'
import { cx } from '../../../lib/format'
import { fontById, fontsFor, GROUP_LABEL, GROUP_ORDER, type CardFont, type FontScript } from '../../../lib/fontCatalog'
import { familyLoaded, linkPreviewFonts } from '../../../lib/storyFonts'

export function FontPicker({ script, value, auto, sample, onChange }: {
  script: FontScript
  /** the picked id, '' = the layout's own */
  value: string
  /** the id the layout uses when nothing is picked */
  auto: string
  sample: string
  onChange: (id: string) => void
}) {
  useEffect(() => { linkPreviewFonts() }, [])
  const fonts = fontsFor(script)
  const autoFont = fontById(script, auto)
  const title = script === 'cjk' ? '中文' : '英文數字'
  return (
    <div role="radiogroup" aria-label={`${title}字型`} className="flex flex-col gap-2">
      <span className="text-[12px] text-muted">{title}</span>
      <Option font={autoFont} label={`跟著版型（${autoFont?.label ?? ''}）`} sample={sample} on={value === ''} onClick={() => onChange('')} wide />
      {GROUP_ORDER.map((g) => {
        const list = fonts.filter((f) => f.group === g)
        if (!list.length) return null
        return (
          <div key={g} className="flex flex-col gap-1.5">
            <span className="text-[11px] text-muted">{GROUP_LABEL[g]}</span>
            <div className="grid grid-cols-2 gap-1.5">
              {list.map((f) => <Option key={f.id} font={f} label={f.label} sample={sample} on={value === f.id} onClick={() => onChange(f.id)} />)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Option({ font, label, sample, on, onClick, wide }: { font: CardFont | undefined; label: string; sample: string; on: boolean; onClick: () => void; wide?: boolean }) {
  // a file face draws its sample only once it is on the page (picking it loads it); until then the sample is plain
  const show = font && (!font.file || familyLoaded(font.family))
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick}
      className={cx('tap-44 min-w-0 rounded-[10px] border px-2.5 py-1.5 text-left cursor-pointer', wide && 'w-full',
        on ? 'border-ink bg-ink/[0.06] ring-1 ring-ink' : 'border-border-strong hover:border-ink-2')}>
      <span className="block truncate text-[19px] leading-snug text-ink" style={show ? { fontFamily: `${font.family}, sans-serif`, fontWeight: font.bold } : undefined}>{sample}</span>
      <span className="block truncate text-[11px] text-muted">{label}{font?.file && !show ? '（選了才下載）' : ''}</span>
    </button>
  )
}

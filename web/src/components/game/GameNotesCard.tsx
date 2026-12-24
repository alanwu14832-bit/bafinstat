import { Card } from '../ui/Card'
import { notesFootnote, type NoteSection } from '../../data/gameNotes'

/** 比賽附註: the box score's small print (data/gameNotes), one 「標籤：內容」 line each. */
export function GameNotesCard({ sections }: { sections: NoteSection[] }) {
  if (!sections.length) return null
  const foot = notesFootnote(sections)
  return (
    <Card title="比賽附註" subtitle="依這場的紀錄整理" className="print:break-inside-avoid">
      <div className="@container/notes">
        <div className="@min-[640px]/notes:columns-2 @min-[1000px]/notes:columns-3 gap-x-10">
          {sections.map((s) => (
            <section key={s.title} className="min-w-0 pb-4 break-inside-avoid">
              <h3 className="text-[14px] font-bold text-ink pb-1.5 mb-2 border-b border-border-strong">{s.title}</h3>
              <ul className="m-0 p-0 list-none flex flex-col gap-1">
                {s.lines.map((l) => (
                  <li key={l.label} className="text-[14px] text-ink leading-[1.6]"><span className="text-ink-2">{l.label}：</span>{l.text}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      {foot && <p className="text-[14px] text-ink-2 leading-[1.5]">{foot}</p>}
    </Card>
  )
}

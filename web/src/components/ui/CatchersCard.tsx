import { useState } from 'react'
import { Card } from './Card'
import { Fig, FigureTable, NameCell, nameWidth } from './FigureTable'
import { MoreRows } from './MoreRows'
import { CS_SMALL_TRIES, type CatcherLine } from '../../data/fieldingView'
import { ipDisplay } from '../../data/stats'
import { pct } from '../../lib/fmt'

/** (the rates line up whatever stands after them) */
const OF = 'inline-block w-[2.3rem] pl-1.5 text-left'

/** this many are all shown; of more the first five, and a button for the rest */
const WHOLE = 6

/** 捕手 (2026-12-24, was a tile a man): what each of them did behind the plate, the most innings first; a row opens the player. */
export function CatchersCard({ rows, onPick, id, className }: { rows: CatcherLine[]; onPick: (name: string) => void; id?: string; className?: string }) {
  const [all, setAll] = useState(false)
  if (!rows.length) return null
  const shown = all || rows.length <= WHOLE ? rows : rows.slice(0, WHOLE - 1)
  return (
    <Card id={id} title="捕手" className={className} subtitle={`局數只算蹲捕的。阻殺率是阻殺 ÷（被盜＋阻殺），灰字：不到 ${CS_SMALL_TRIES} 次`}>
      <div className="@container">
        <FigureTable label="捕手" rows={shown} rowKey={(c) => c.name} onRow={(c) => onPick(c.name)} rowLabel={(c) => `${c.name}：蹲捕 ${ipDisplay(c.outs)} 局，被盜 ${c.sb}，阻殺 ${c.cs}，捕逸 ${c.pb}`}
          columns={[
            { key: 'name', head: <span className="sr-only">捕手</span>, width: nameWidth(rows.map((c) => c.name), 27), align: 'left', cell: (c) => <NameCell name={c.name} /> },
            { key: 'ip', head: '局數', width: 14, cell: (c) => <Fig>{ipDisplay(c.outs)}</Fig> },
            { key: 'cs', head: <>阻殺率<span className={OF} /></>, cell: (c) => <span className="whitespace-nowrap"><Fig lead soft={c.tries < CS_SMALL_TRIES} className={c.tries < CS_SMALL_TRIES ? 'font-medium!' : undefined}>{pct(c.csPct)}</Fig><span className={`${OF} figure text-[14px] font-medium text-ink-2`}>{c.tries > 0 && `${c.cs}/${c.tries}`}</span></span> },
            { key: 'sb', head: '被盜', width: 13, cell: (c) => <Fig>{c.sb}</Fig> },
            { key: 'pb', head: '捕逸', width: 13, cell: (c) => <Fig>{c.pb}</Fig> },
          ]} />
        {shown.length < rows.length && <MoreRows n={rows.length - shown.length} unit="人" onClick={() => setAll(true)} />}
      </div>
    </Card>
  )
}

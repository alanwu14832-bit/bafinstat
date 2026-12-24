import type { CSSProperties } from 'react'
import type { FieldSide, OppBatterScout } from '../../data/pregame'
import { PREGAME_SMALL } from '../../data/pregame'
import { spoken } from '../../data/gameText'
import { f3 } from '../../lib/fmt'
import { cx } from '../../lib/format'
import { fillOf, inkOf } from '../charts/FieldSlices'
import { Card } from '../ui/Card'
import { Fig, FigureTable, NameCell, nameEms, type FigureColumn } from '../ui/FigureTable'

const SIDES: Array<[FieldSide, string]> = [['L', '左'], ['C', '中'], ['R', '右']]
/** 長打, 三振, 保送: where the table has the room */
const ROOMY = '@max-lg/their:hidden'
/** Rows a finger hits (as in 打擊's table), and lower ones on paper — from an iPad too, whose pointer stays coarse there. */
const ROWS = 'pointer-coarse:[&_tbody_tr>*]:h-11 pointer-coarse:[&_tbody_button]:h-[43px] print:[&_tbody_tr>*]:h-8! print:[&_tbody_button]:h-[31px]!'
/** The batter whose balls the field shows: a band a little deeper than the hover, with a bar in the card's margin. */
const PICKED = '[&_tr:has([aria-pressed=true])]:bg-[var(--picked)] [&_tr:has([aria-pressed=true])>th]:shadow-[-7px_0_0_var(--picked),-10px_0_0_var(--ink)] [&_tr:has([aria-pressed=true])>td:last-child]:shadow-[7px_0_0_var(--picked)]'

/**
 * 對方打線 (2026-12-24): their batters in the order they last batted against us, what each did against our pitchers, and which side he
 * hit it to — in greys, the deeper the more, as the field beside it. A row picks its batter: the field then shows his balls.
 */
export function OppLineupCard({ list, pick, onPick, className }: { list: OppBatterScout[]; pick: string | null; onPick: (name: string | null) => void; className?: string }) {
  const max = Math.max(0, ...list.flatMap((b) => SIDES.map(([s]) => b.field.sides[s]))), small = list.filter((b) => b.small).length
  // (all of them small: said once, and the figures stay in ink)
  const soft = (b: OppBatterScout) => b.small && small < list.length
  const note = small === 0 ? '' : small === list.length ? `都不到 ${PREGAME_SMALL} 個打席` : `灰字不到 ${PREGAME_SMALL} 個打席`
  const columns: Array<FigureColumn<OppBatterScout>> = [
    { key: 'name', align: 'left', head: <><span className="inline-block w-7">棒</span>打者</>, width: `calc(${nameEms(list.map((b) => spoken(b.name)))}em + 28px)`, cell: (b) => <span className="flex items-baseline"><span className="figure w-7 shrink-0 text-[17px] font-semibold text-ink-2">{b.unnamed ? '' : b.lastOrder ?? '—'}</span><NameCell name={spoken(b.name)} /></span> },
    { key: 'h', head: '安打-打數', cell: (b) => <Fig soft={soft(b)}>{b.line.h}-{b.line.ab}</Fig> },
    { key: 'avg', head: '打擊率', cell: (b) => <Fig lead soft={soft(b)}>{f3(b.line.avg)}</Fig> },
    { key: 'xbh', head: '長打', hide: ROOMY, cell: (b) => <Fig soft={soft(b)}>{b.line.xbh}</Fig> },
    { key: 'so', head: '三振', hide: ROOMY, cell: (b) => <Fig soft={soft(b)}>{b.line.so}</Fig> },
    { key: 'bb', head: '保送', hide: ROOMY, cell: (b) => <Fig soft={soft(b)}>{b.line.bb + b.line.hbp}</Fig> },
    ...SIDES.map(([s, word], i): FigureColumn<OppBatterScout> => ({
      key: s, width: i === 0 ? 'max(44px, calc(8cqw + 12px))' : 'max(32px, 8cqw)', head: <span className={cx('block text-center', i === 0 && 'pl-3')}>{word}</span>,
      cell: (b) => { const n = b.field.sides[s]; return <span className={cx('block', i === 0 && 'pl-3')}><span data-side={s} className="mx-px h-[30px] print:h-6 flex items-center justify-center figure text-[17px] font-bold" style={{ background: fillOf(n, max, 'theirs'), color: inkOf(n, max, 'theirs') }}>{n || ''}</span></span> },
    })),
  ]
  return (
    <Card title="對方打線" subtitle="上次對我隊的棒次、對我隊投手的成績，和球打到左、中、右的次數" className={cx('print:break-inside-avoid', className)}
      action={note && list.length > 0 ? <span className="text-[14px] font-medium text-ink-2 sm:py-1.5">{note}</span> : undefined}>
      {list.length ? (
        <div className="@container/their" style={{ '--picked': 'color-mix(in srgb, var(--ink) 10%, var(--surface))' } as CSSProperties}>
          <FigureTable label="對方打線" columns={columns} rows={list} rowKey={(b) => b.name} onRow={(b) => onPick(pick === b.name ? null : b.name)} pressed={(b) => pick === b.name}
            rowLabel={(b) => `${spoken(b.name)}：${b.lastOrder && !b.unnamed ? `第 ${b.lastOrder} 棒，` : ''}${b.line.ab} 打數 ${b.line.h} 安打，三振 ${b.line.so}，保送 ${b.line.bb + b.line.hbp}；左 ${b.field.sides.L}、中 ${b.field.sides.C}、右 ${b.field.sides.R}`}
            className={cx(PICKED, ROWS)} />
        </div>
      ) : <p className="m-0 text-[14px] text-ink-2">還沒有對方打者的紀錄</p>}
    </Card>
  )
}

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { AtBat as AtBatData, AtBatMark } from '../../data/atBat'
import type { PlayerPhoto } from '../../data/playerPhotos'
import type { GridTone } from '../../data/gameText'
import type { HalfCard } from '../../data/liveFacts'
import { spoken } from '../../data/broadcast'
import { kmhText, speedClass } from '../../data/speeds'
import { cx } from '../../lib/format'
import { Portrait } from '../ui/Portrait'
import { EdgeFade } from '../ui/ScrollFade'

/**
 * 本打席 (2026-12-24, the approved art direction): who is at the plate, his season so far, every pitch with the count after it, who
 * throws and who is next. On a phone a strip right under the board; from 600 px a card. While they bat it is about our pitcher.
 * His photo stands at the right on a pale ground; without one, his number.
 *
 * The photo card lies over all of it, in a box of its own: on a phone that box reaches up over the board's foot (`lift`).
 */
const BAR: Record<AtBatMark['tone'], string> = { ball: '#2f9e5f', strike: '#d99a2b', play: 'var(--ink)', run: 'var(--ours)' }
const TONE: Record<GridTone, string> = { hit: 'text-accent-text', out: 'text-ink-2', on: 'text-ink', other: 'text-ink-2' }

export function AtBat({ a, photo, number, note, card, due, over, tall, lift = 0, children }: {
  a: AtBatData | null; photo?: PlayerPhoto; number?: string
  /** 「再投 5 球就要多休一天」 for the coaches */
  note?: ReactNode
  /** the half-inning's fact, and who leads off once the side is retired */
  card?: HalfCard | null; due?: string
  /** the game is over, 結束比賽 not tapped yet */
  over?: string
  /** the photo card is up: the strip keeps the height it needs when there is nobody at bat any more */
  tall?: boolean
  /** how far the photo card reaches up over the board, in px (boardSize cardRoom) */
  lift?: number
  /** the photo card, over everything here */
  children?: ReactNode
}) {
  return (
    <section aria-label="本打席" className="live-atbat @container/ab relative bg-surface text-ink">
      {a ? (
        <>
          <div className="relative min-h-[184px] @min-[600px]/ab:min-h-[236px] overflow-hidden rounded-t-[inherit]">
            <div aria-hidden className="absolute inset-y-0 right-0 w-[58%] @min-[600px]/ab:w-[53%] overflow-hidden"><Portrait ground="card" batting={!a.pitching} photo={photo} number={number} at={0.56} tall={1.62} top={0.05} wash="none" width={420} numberSize={1.06} /></div>
            <div className="relative pt-4 @min-[600px]/ab:pt-6 pl-[var(--row-in)] whitespace-nowrap">
              <div className="flex items-baseline gap-2 @min-[600px]/ab:gap-3 text-[28px] @min-[600px]/ab:text-[40px] leading-[1.28] font-bold"><h2 className="font-display text-[length:inherit] leading-[inherit] font-bold">{a.name || (a.pitching ? '投手' : '打者')}</h2>{number && <span className="figure leading-none text-ink-2">{number}</span>}</div>
              <div className="text-[14px] leading-[1.5] text-ink-2 flex flex-col @min-[600px]/ab:flex-row @min-[600px]/ab:gap-3"><span>{a.role}{a.pitching && <Fastest kmh={a.fastest} className="@min-[600px]/ab:hidden" />}</span><span>{a.today}{a.pitching && <Fastest kmh={a.fastest} className="max-[599px]:hidden" />}{a.results.length > 0 && <span aria-hidden className="hidden @min-[600px]/ab:inline ml-3">{a.results.map((r, i) => <span key={i} title={r.title} className={cx('mr-2 font-medium', TONE[r.tone])}>{r.text}</span>)}</span>}</span></div>
              {a.figures.length > 0 && (
                <dl className="m-0 flex gap-4 @min-[600px]/ab:gap-7 mt-3.5 @min-[600px]/ab:mt-[22px]">
                  {a.figures.map((x) => <div key={x.label} className="flex flex-col-reverse"><dt className="text-[14px] leading-[1.4] font-medium text-ink-2">{x.label}</dt><dd className="m-0 figure text-[28px] @min-[600px]/ab:text-[40px] leading-[1.05] font-bold tabular-nums">{x.value}</dd></div>)}
                </dl>
              )}
              {a.first && <div className="font-display font-bold text-[20px] leading-[1.5] mt-4 @min-[600px]/ab:mt-6">{a.first}</div>}
            </div>
          </div>
          <div className="mx-[var(--row-in)] border-t border-border-strong pt-2.5 @min-[600px]/ab:pt-4 @min-[600px]/ab:flex @min-[600px]/ab:items-start @min-[600px]/ab:justify-between @min-[600px]/ab:gap-6">
            <Marks a={a} />
            <div className="mt-1.5 @min-[600px]/ab:mt-0 pb-3.5 @min-[600px]/ab:pb-6 min-w-0 shrink-0 @min-[600px]/ab:max-w-[56%] text-[14px] leading-[1.6] @min-[600px]/ab:leading-[1.7] text-ink-2 @min-[600px]/ab:text-right">
              <div className="flex @min-[600px]/ab:flex-col justify-between gap-x-4 min-w-0">
                <Pair label={a.other.label} className="min-w-0 truncate">{a.other.who}<span className="ml-3">{a.other.facts}</span><Fastest kmh={a.other.fastest} className="text-ink-2 max-[599px]:hidden" /></Pair>
                {a.next.length > 0 && <Pair label="下一棒" className="shrink-0">{a.next.map((b, i) => <span key={b.order} className={cx(i > 0 && 'hidden @min-[600px]/ab:inline')}>{i > 0 && '、'}{spoken(b.name) || `${b.order} 棒`}</span>)}</Pair>}
              </div>
              {a.bases !== '無人' && <Pair label="壘上" className="truncate">{a.bases.split('・').join('　')}</Pair>}
              {note}
            </div>
          </div>
          {a.results.length > 0 && <span className="sr-only">今天：{a.results.map((r) => r.title).join('、')}</span>}
        </>
      ) : <p className={cx('px-[var(--row-in)] py-6 text-[14px] text-ink-2', tall && 'min-h-[276px] @min-[600px]/ab:min-h-[336px]')}>{over ?? '還沒開打'}</p>}
      {(card || due) && a && <HalfLine card={card} due={due} />}
      <div className="absolute inset-x-0 bottom-0 z-[2] overflow-hidden rounded-[inherit] pointer-events-none" style={{ top: -lift }}>{children}</div>
    </section>
  )
}
/** a pitcher's fastest today, beside the pitcher it belongs to */
const Fastest = ({ kmh, className }: { kmh: number | null; className?: string }) => (kmh === null ? null : <span className={cx('ml-3', className)}>最快 <b className={cx('font-semibold', speedClass(kmh) || 'text-ink')}>{kmhText(kmh)}</b></span>)
const Pair = ({ label, className, children }: { label: string; className?: string; children: ReactNode }) => <div className={className}>{label}<span className="ml-2 font-medium text-ink">{children}</span></div>

/** Every pitch: its word, the count after it, its speed. More than fit: the row scrolls, keeps to the newest, and fades where it goes on. */
function Marks({ a }: { a: AtBatData }) {
  const box = useRef<HTMLDivElement>(null), n = a.marks.length, [past, setPast] = useState({ left: false, right: false })
  const look = () => { const el = box.current; if (!el) return; const left = el.scrollLeft > 4, right = el.scrollWidth - el.clientWidth - el.scrollLeft > 4; setPast((p) => (p.left === left && p.right === right ? p : { left, right })) }
  useLayoutEffect(() => { const el = box.current; if (el) el.scrollLeft = el.scrollWidth; look() }, [n, a.name])
  return (
    <div className="relative min-w-0 flex-1">
    <div ref={box} role="table" aria-label={`本打席 ${a.pitches} 球`} onScroll={look} className={cx('min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none]', a.speeds ? 'min-h-[66px]' : 'min-h-[47px]')}>
      {n ? (
        <div role="row" className="flex gap-1.5 w-max">
          {a.marks.map((m) => (
            <div key={m.key} role="cell" data-mark={m.key} title={m.title} className="shrink-0 min-w-[52px] @min-[600px]/ab:min-w-[58px] border-t-[3px] pt-[5px]" style={{ borderTopColor: BAR[m.tone] }}>
              <span className="sr-only">{m.title}</span>
              <div aria-hidden className="text-[14px] leading-[1.3] font-medium whitespace-nowrap">{m.word}</div>
              <div aria-hidden className={cx('leading-[1.25] font-bold whitespace-nowrap', m.end || !/^\d/.test(m.foot) ? 'text-[14px] pt-0.5' : 'figure text-[17px] @min-[600px]/ab:text-[20px]')}>{m.foot}</div>
              {a.speeds && m.key.startsWith('p') && <div aria-hidden className={cx('figure text-[14px] leading-[1.3] tabular-nums', m.kmh ? speedClass(m.kmh) || 'text-ink-2' : 'text-ink-2')}>{m.kmh ?? '未測'}</div>}
            </div>
          ))}
        </div>
      ) : <div role="row"><span role="cell" className="text-[14px] leading-[1.4] text-ink-2">還沒投球</span></div>}
    </div>
    <EdgeFade side="left" show={past.left} /><EdgeFade show={past.right} />
    </div>
  )
}

/** The half-inning's fact in one line (a tap opens the rest of it), and who leads off after the last out. */
function HalfLine({ card, due }: { card?: HalfCard | null; due?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mx-[var(--row-in)] border-t border-border-strong py-1.5 text-[14px] leading-[1.5]">
      {card && (
        <button key={card.id} type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={card.text} className={cx('w-full min-h-9 flex gap-2.5 text-left cursor-pointer', open ? 'items-start py-1.5' : 'items-center')}>
          <span className="shrink-0 font-bold text-accent-text whitespace-nowrap">{card.kicker}{card.figure && <span className="figure ml-1 text-[17px] leading-none tabular-nums">{card.figure}</span>}</span>
          <span className={cx('min-w-0', !open && 'truncate')}>{card.text}</span>
        </button>
      )}
      {due && <div className="py-1.5 truncate"><span className="text-ink-2">攻守交換後</span><span className="ml-2 font-medium">{due}</span></div>}
    </div>
  )
}

/** 大螢幕: the batter and the pitcher facing each other at the end of the last line (`k`: how large the screen's board is drawn). */
export function Duo({ rows, k }: { rows: Array<{ name: string; number?: string; line: ReactNode }>; k: number }) {
  const px = (v: number) => Math.round(v * k), soft = 'color-mix(in srgb, var(--board-ink) 80%, transparent)', who = px(40)
  return (
    <span className="absolute inset-y-0 flex items-center" style={{ right: px(72) }}>
      {rows.map((r, i) => (
        <span key={i} className="block min-w-0" style={{ width: px(330), paddingLeft: px(24), borderLeft: '1px solid color-mix(in srgb, var(--board-ink) 20%, transparent)' }}>
          <span className="flex items-baseline whitespace-nowrap" style={{ gap: px(12) }}><span className="truncate" style={{ font: `700 ${who}px/1.25 var(--font-display)` }}>{r.name}</span>{r.number && <span className="figure font-bold" style={{ fontSize: who, lineHeight: 1, color: soft }}>{r.number}</span>}</span>
          <span className="block truncate" style={{ fontSize: Math.max(12, px(28)), lineHeight: 1.35, color: soft }}>{r.line}</span>
        </span>
      ))}
    </span>
  )
}

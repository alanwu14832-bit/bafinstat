import { memo, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { cx } from '../../lib/format'
import type { Frame, LineNow, PlateNow } from '../../lib/scoreMotion'
import type { Half2 } from '../../data/boardPlay'
import { KCard } from '../ui/Plate'
import { boardSize, nameSize, type BoardSize } from './boardSize'

/**
 * 計分板 (2026-12-24, the approved art direction): the two scores on their plates with the field between them — the runners on it by
 * their numbers —, the line score hung plate by plate, and the last play in a few words. One picture of the game at one moment
 * (lib/scoreMotion Frame), drawn at the width it is given (boardSize): the same board on a phone, an iPad, a computer, 大螢幕, the
 * FINAL board between games and a finished game's page.
 *
 * Colour says one thing here: the light colour is what has just been scored, the side at bat and the runners; white is both
 * teams' scores; grey is the side that lost, once it is over; red is the outs and LIVE.
 */
export interface BoardTeam { name: string; mark: (size: number) => ReactNode }

/** The board's own width (0 before it is on the page: a phone's). `big`: the height of the screen it fills (`data-board-wall`) — never of its
 *  own box, whose height is what the answer decides: the two chased each other at every frame on a 720 px screen. */
export function useBoardSize(ref: RefObject<HTMLElement | null>, big = false): BoardSize {
  const [box, setBox] = useState<{ w: number; h: number; short?: boolean; win?: number }>({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // (turned on its side a phone's board changes its width, so the height is read again with it)
    const screen = big ? el.closest<HTMLElement>('[data-board-wall]') : null
    const read = () => { const w = Math.round(el.clientWidth), h = Math.round(screen?.clientHeight ?? 0), short = window.innerHeight < 480, win = window.innerWidth; setBox((b) => (b.w === w && (b.h === h || !big) && b.short === short && b.win === win ? b : { w, h, short, win })) }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    if (screen) ro.observe(screen)
    return () => ro.disconnect()
  }, [ref, big])
  return boardSize(box.w, big ? { h: box.h || 900 } : undefined, box.short, box.win)
}

const SOFT = 'color-mix(in srgb, var(--board-ink) 66%, transparent)', RULE = '1px solid color-mix(in srgb, var(--board-ink) 12%, transparent)'
const FIG = 'var(--font-figure)', TIGHT = '"Barlow Condensed", var(--font-figure)', SERIF = 'var(--font-display)'
const inkOf = (lit: number, dim: number) => (dim > 0 ? `color-mix(in srgb, var(--board-dim) ${Math.round(dim * 100)}%, var(--board-ink))` : lit >= 1 ? 'var(--board-lit)' : lit <= 0 ? 'var(--board-ink)' : `color-mix(in srgb, var(--board-lit) ${Math.round(lit * 100)}%, var(--board-ink))`)
/** Every frame makes its picture anew; what has not changed in it is not drawn again. */
const alike = (a: unknown, b: unknown): boolean => Object.is(a, b) || (typeof a === 'object' && typeof b === 'object' && !!a && !!b && !Array.isArray(a) === !Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => alike((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])))
const FACE: CSSProperties = { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', background: 'var(--board-plate)', boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.11), inset 0 -2px 0 rgb(0 0 0 / 0.32)', fontWeight: 700, lineHeight: 1, fontVariantNumeric: 'lining-nums' }

/** One figure on its plate; a new one comes up from below over the one that hung there. */
const Hung = memo(function Hung({ now, was, up, lit, wasLit, dim, f, r, slot = false, className, style }: PlateNow & { f: number; r: number; slot?: boolean; className?: string; style?: CSSProperties }) {
  const face = (v: string, color: string): CSSProperties => ({ ...FACE, color, fontSize: f, fontFamily: v.length > 1 ? TIGHT : FIG, paddingBottom: Math.round(f * 0.1) })
  return (
    <span data-hung={now || undefined} className={cx('relative block overflow-hidden shrink-0', className)} style={{ borderRadius: r, background: 'var(--board-slot)', boxShadow: slot ? 'inset 0 1px 3px rgb(0 0 0 / 0.8)' : undefined, ...style }}>
      {up !== 0 && was !== '' && <span aria-hidden style={face(was, inkOf(wasLit, dim))}>{was}</span>}
      {now !== '' && <span style={{ ...face(now, inkOf(lit, dim)), ...(up !== 0 ? { transform: `translateY(${(up * 102).toFixed(1)}%)` } : {}) }}>{now}</span>}
    </span>
  )
})

/** One team of the face-off: its name, its score, its mark, and whether it is at bat. */
const Side = memo(function Side({ s, team, plate, glow, batting, right, room }: { s: BoardSize; team: BoardTeam; plate: PlateNow; glow: number; batting: boolean; right: boolean; room: number }) {
  const edge = right ? 'right' : 'left', light = 34 * s.pw / 88, base = s.name
  const size = nameSize(team.name, room, base === 28 ? [28, 20, 17] : base === 20 ? [20, 17, 14] : [base, base * 0.8, base * 0.66])
  return (
    <>
      {glow > 0 && <span aria-hidden className="absolute" style={{ top: s.py - light, [edge]: s.px - light, width: s.pw + 2 * light, height: s.ph + 2 * light, opacity: glow, background: 'radial-gradient(closest-side, color-mix(in srgb, var(--board-lit) 62%, transparent), transparent)' }} />}
      <span className="absolute truncate" style={{ top: s.ny + (base - size) * 0.65, [edge]: s.px, maxWidth: room, font: `700 ${size}px/1.3 ${SERIF}`, letterSpacing: '-0.01em', textAlign: edge }}>{team.name}</span>
      <Hung {...plate} f={s.pf} r={s.r + 2} style={{ position: 'absolute', top: s.py, [edge]: s.px, width: s.pw, height: s.ph }} />
      <span className={cx('absolute flex items-center', right && 'flex-row-reverse')} style={{ top: s.my, [edge]: s.px, gap: s.mk * 0.3 }}>
        <span className="shrink-0 flex">{team.mark(s.mk)}</span>
        <span className="whitespace-nowrap font-bold" style={{ fontSize: s.lab, lineHeight: 1, color: 'var(--board-lit)', visibility: batting ? 'visible' : 'hidden' }}>進攻中</span>
      </span>
    </>
  )
}, (a, b) => a.s === b.s && a.team === b.team && a.glow === b.glow && a.batting === b.batting && a.room === b.room && alike(a.plate, b.plate))

const BASES: Array<[number, number]> = [[150, 118], [100, 68], [50, 118]], PATHS = ['M100 168L150 118', 'M150 118L100 68', 'M100 68L50 118', 'M50 118L100 168'], LEN = 70.72
const HOME = 'M92 160H108V168L100 176L92 168Z', DIAMOND = 'M100 168L150 118L100 68L50 118Z'
const DISC_INK = 'var(--board-lit-ink)'
/** The field: who is on which base, and while a play is on where the ball went and who is running. */
export function BoardField({ f, label, className, style }: { f: Pick<Frame, 'men' | 'paths' | 'ball' | 'crosses' | 'touch' | 'whole'>; label: string; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 200 184" role="img" aria-label={label} className={cx('block overflow-visible', className)} style={style}>
      <path d="M100 168L8 76Q100 -36 192 76Z" fill="rgb(243 239 231 / 0.045)" stroke="rgb(243 239 231 / 0.3)" strokeWidth="1.4" strokeLinejoin="round" />
      {f.whole > 0 && <path d={DIAMOND} fill="var(--board-lit)" opacity={f.whole * 0.92} />}
      <path d={DIAMOND} fill="none" stroke="rgb(243 239 231 / 0.34)" strokeWidth="1.6" />
      {f.paths.map((p, i) => p.o > 0 && <path key={i} d={PATHS[i]} stroke="var(--board-lit)" strokeWidth="5" strokeDasharray={LEN} strokeDashoffset={(LEN * p.off).toFixed(1)} opacity={p.o} />)}
      {f.ball && f.ball.trail > 0 && <path d={f.ball.path} fill="none" stroke="var(--board-ink)" strokeWidth="1.6" strokeDasharray="2 5" strokeLinecap="round" opacity={f.ball.trail} />}
      {f.ball && f.ball.land.o > 0 && <circle cx={f.ball.land.x} cy={f.ball.land.y} r={f.ball.land.r} fill="none" stroke="var(--board-ink)" strokeWidth="1.6" opacity={f.ball.land.o} />}
      {BASES.map(([x, y]) => <rect key={x} x={x - 7} y={y - 7} width="14" height="14" transform={`rotate(45 ${x} ${y})`} fill="var(--board)" stroke="rgb(243 239 231 / 0.62)" strokeWidth="1.6" />)}
      <path d={HOME} fill="var(--board)" stroke="rgb(243 239 231 / 0.62)" strokeWidth="1.6" />
      {f.touch > 0 && <path d={HOME} fill="color-mix(in srgb, var(--board-lit) 55%, #fff)" opacity={f.touch} />}
      {f.men.map((m) => (
        <g key={m.key} data-man={m.key} transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`} opacity={m.o < 1 ? m.o : undefined}>
          <circle r="13.5" fill="var(--board-lit)" stroke="var(--board)" strokeWidth="2.4" />
          {/* (three digits, or a name's first character, a little smaller) */}
          <text textAnchor="middle" dy={m.n.length > 2 ? 4.4 : 5} fontFamily={FIG} fontWeight="700" fontSize={m.n.length > 2 ? 12 : 15.4} fill={DISC_INK}>{m.n}</text>
        </g>
      ))}
      {f.crosses.map((x) => <path key={x.key} transform={`translate(${x.x} ${x.y})`} d="M-8 -8L8 8M8 -8L-8 8" stroke="#ff7a6b" strokeWidth="4" strokeLinecap="round" opacity={x.o} />)}
      {f.ball && f.ball.o > 0 && <circle cx={f.ball.x.toFixed(1)} cy={f.ball.y.toFixed(1)} r={f.ball.r.toFixed(2)} fill="#fff" opacity={f.ball.o} />}
    </svg>
  )
}

const LAMP = { S: '#e5a53a', B: '#4cc47a', O: '#e0554a' } as const
const Lamps = memo(function Lamps({ s, on, gap, d, f }: { s: number; on: { s: number; b: number; o: number } | null; gap: number; d: number; f: number }) {
  if (!on) return null
  return (
    <span role="img" aria-label={`${on.s} 好 ${on.b} 壞 ${on.o} 出局`} className="absolute inset-x-0 flex justify-center" style={{ gap: s }}>
      {([['S', 2, on.s], ['B', 3, on.b], ['O', 2, on.o]] as const).map(([l, n, k]) => (
        <span key={l} aria-hidden data-lamp={`${l}${k}`} className="figure flex items-center font-semibold" style={{ gap, fontSize: f, lineHeight: 1, color: SOFT }}>{l}
          {Array.from({ length: n }, (_, i) => <span key={i} className="rounded-full" style={{ width: d, height: d, background: i < k ? LAMP[l] : 'rgb(243 239 231 / 0.17)' }} />)}
        </span>
      ))}
    </span>
  )
}, (a, b) => a.s === b.s && a.gap === b.gap && a.d === b.d && a.f === b.f && a.on?.s === b.on?.s && a.on?.b === b.on?.b && a.on?.o === b.on?.o && !a.on === !b.on)

/** The face-off: the visitors, the field with the inning and the count, the home side. `finished`: a game that was over before
 *  this board came up (between games, a game's page): its 勝 is white, not lit. */
export function FaceOff({ s, f, teams, bases, finished = false, word = '終場' }: { s: BoardSize; f: Frame; teams: readonly [BoardTeam, BoardTeam]; bases: string; finished?: boolean; /** where the inning stands once there is none */ word?: string }) {
  // (a name has the room up to the inning in the middle)
  const middle = (f.over ? word.length : 3.6) * s.inn, room = Math.floor(s.faceW / 2 - s.px - middle / 2 - s.inn * 0.7), plain = f.plaque?.text === '和' || finished
  return (
    <div className="relative" style={{ height: s.top }}>
      <div className="absolute left-1/2 -translate-x-1/2" style={{ top: s.fy, width: s.fw, opacity: f.field < 1 ? f.field : undefined }}><BoardField f={f} label={bases} style={{ width: s.fw, height: Math.round(s.fw * 0.92) }} /></div>
      <Side s={s} team={teams[0]} plate={f.score[0]} glow={f.glow[0]} batting={f.batting === 0} right={false} room={room} />
      <Side s={s} team={teams[1]} plate={f.score[1]} glow={f.glow[1]} batting={f.batting === 1} right room={room} />
      <span data-inning={f.over ? 'over' : `${f.inning}${f.half ? 'bottom' : 'top'}`} className="figure absolute left-1/2 -translate-x-1/2 whitespace-nowrap font-bold" style={{ top: s.iy, fontSize: s.inn, lineHeight: 1.4 }}>
        {f.over ? word : <><span aria-hidden style={{ color: 'var(--board-lit)', marginRight: s.inn * 0.24 }}>{f.half ? '▼' : '▲'}</span>{f.inning} 局{f.half ? '下' : '上'}</>}
      </span>
      {f.plaque && (
        <span data-plaque={f.plaque.text} className="absolute left-1/2 overflow-hidden" style={{ top: s.fy + s.fw * 0.575 - s.win / 2, width: s.win, height: s.win, marginLeft: -s.win / 2, borderRadius: s.r + 2 }}>
          <span className="absolute inset-0 flex items-center justify-center" style={{ transform: f.plaque.up ? `translateY(${(f.plaque.up * 110).toFixed(1)}%)` : undefined, borderRadius: s.r + 2, background: plain ? 'var(--board-ink)' : 'var(--board-lit)', color: plain ? '#17120a' : 'var(--board-lit-ink)', font: `700 ${s.winF}px/1 ${SERIF}` }}>{f.plaque.text}</span>
        </span>
      )}
      <div className="absolute inset-x-0" style={{ top: s.lampY }}><Lamps s={s.group} on={f.lamps} gap={s.gap} d={s.lampD} f={s.lampF} /></div>
    </div>
  )
}

/** Extra innings: the row scrolls under the marks at the left and R H E at the right, which cover the board's own margin as well (a
 *  row that is only a few pixels too long would otherwise end under R, the inning in play hidden: 2026-12-24). Only a row that
 *  does scroll (`long`) has a ground under them: it cut the light behind a plate that has just been scored on. */
const pinLeft = (s: BoardSize, long: boolean): CSSProperties => ({ width: s.mark + s.lsP, paddingLeft: s.lsP, marginLeft: -s.lsP, marginRight: Math.round(s.mark * 0.18), boxSizing: 'border-box', background: long ? 'var(--board)' : undefined })
const pinRight = (s: BoardSize, long: boolean): CSSProperties => ({ gap: s.cg, paddingLeft: s.cg, paddingRight: s.pr, marginRight: -s.pr, background: long ? 'var(--board)' : undefined })
const LineRow = memo(function LineRow({ s, team, line, over, long }: { s: BoardSize; team: BoardTeam; line: LineNow; over: boolean; long: boolean }) {
  const small: CSSProperties = { width: s.hw, fontSize: s.hf, lineHeight: `${s.ch}px`, textAlign: 'center', color: 'color-mix(in srgb, var(--board-ink) 82%, transparent)' }
  return (
    <div role="row" className="flex items-center" style={{ gap: s.cg, height: s.ch, marginBottom: Math.round(s.ch * 0.1) }}>
      <span role="rowheader" className="shrink-0 flex sticky left-0 z-[1]" style={pinLeft(s, long)}><span aria-hidden className="flex">{team.mark(s.mark)}</span><span className="sr-only">{team.name}</span></span>
      {line.cells.map((c, i) => <span key={i} role="cell" className="flex" style={{ flex: '1 1 0', minWidth: s.cw }}><Hung {...c} f={s.cf} r={s.r} className="w-full" style={{ height: s.ch }} dim={over && c.now === 'X' ? 1 : c.dim} />{c.slot && <span className="sr-only">還沒打</span>}</span>)}
      <span role="none" data-pinned className="shrink-0 flex items-center sticky right-0 z-[1]" style={pinRight(s, long)}>
        <span role="cell" className="shrink-0 flex"><Hung {...line.r} f={s.rf} r={s.r} style={{ width: s.rw, height: s.ch }} /></span>
        <span role="cell" className="figure shrink-0 font-semibold tabular-nums" style={small}>{line.h.now}</span>
        <span role="cell" className="figure shrink-0 font-semibold tabular-nums" style={small}>{line.e}</span>
      </span>
    </div>
  )
}, (a, b) => a.s === b.s && a.team === b.team && a.over === b.over && a.long === b.long && alike(a.line, b.line))
/** The line score, a plate an inning. More innings than the board is wide for: the row scrolls and follows the inning in play.
 *  (No transitions in it: reduced motion gives every element one of 0.01 ms, and the row was measured before the marks had their width.) */
export function LineScore({ s, f, teams, rule = true }: { s: BoardSize; f: Frame; teams: readonly [BoardTeam, BoardTeam]; rule?: boolean }) {
  const box = useRef<HTMLDivElement>(null), n = f.line[0].cells.length, [long, setLong] = useState(false)
  useLayoutEffect(() => {
    const el = box.current, more = !!el && el.scrollWidth > el.clientWidth + 1
    setLong(more)
    if (more) el.scrollLeft = f.over ? el.scrollWidth : Math.max(0, (f.inning - 3) * (s.cw + s.cg))
  }, [f.inning, f.over, n, s.cw, s.cg, s.w])
  const head: CSSProperties = { fontSize: s.lhF, lineHeight: 1, textAlign: 'center' }
  return (
    <div role="table" aria-label="逐局比分" ref={box} className="overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] transition-none [&_*]:transition-none" style={{ height: s.ls, paddingTop: s.lsT, boxSizing: 'border-box', borderTop: rule ? RULE : undefined }}>
      <div role="none" style={{ width: 'max-content', minWidth: '100%', padding: `0 ${s.pr}px 0 ${s.lsP}px`, boxSizing: 'border-box' }}>
        <div role="row" className="figure flex items-center font-semibold" style={{ gap: s.cg, height: s.lh, color: SOFT }}>
          <span role="columnheader" className="shrink-0 self-stretch sticky left-0 z-[1]" style={pinLeft(s, long)}><span className="sr-only">隊伍</span></span>
          {f.line[0].cells.map((_, i) => <span key={i} role="columnheader" style={{ ...head, flex: '1 1 0', minWidth: s.cw, color: !f.over && i + 1 === f.inning ? 'var(--board-ink)' : undefined }}>{i + 1}</span>)}
          <span role="none" data-pinned className="shrink-0 flex items-center sticky right-0 z-[1]" style={{ ...pinRight(s, long), height: s.lh }}>
            <span role="columnheader" className="shrink-0" style={{ ...head, width: s.rw, color: 'var(--board-ink)' }}>R</span>
            <span role="columnheader" className="shrink-0" style={{ ...head, width: s.hw }}>H</span>
            <span role="columnheader" className="shrink-0" style={{ ...head, width: s.hw }}>E</span>
          </span>
        </div>
        <LineRow s={s} team={teams[0]} line={f.line[0]} over={f.over} long={long} />
        <LineRow s={s} team={teams[1]} line={f.line[1]} over={f.over} long={long} />
      </div>
    </div>
  )
}

/** The last play: who, what he did, and who came home on it. `side`: what stands at the right of it (大螢幕's two facing each other). */
export function LastLine({ s, f, side, sideWidth, rule = true, full }: { s: BoardSize; f: Frame; side?: ReactNode; /** its room, in px (大螢幕: nearly half) */ sideWidth?: number; rule?: boolean; /** the whole sentence, for a screen reader */ full: string }) {
  const { was, now, turn, what, back, alone } = f.said
  const line = (w: Frame['said']['now'], y: number, a: number, b: number) => (
    <span className="absolute inset-0 flex flex-col justify-center" style={{ padding: `0 ${s.lp}px`, gap: s.back * 0.15, transform: y ? `translateY(${(y * 100).toFixed(1)}%)` : undefined }}>
      <span className="truncate" style={{ lineHeight: 1.25 }}><span style={{ font: `700 ${s.who}px/1.25 ${SERIF}` }}>{w.who}</span><span className="font-medium" style={{ fontSize: s.what, marginLeft: w.who ? s.who * 0.5 : 0, opacity: a < 1 ? a : undefined }}>{w.what}</span></span>
      {w.back && <span className="truncate" style={{ fontSize: s.back, lineHeight: 1.35, color: SOFT, opacity: b < 1 ? b : undefined }}>{w.back}</span>}
    </span>
  )
  // (three cards on a phone; a screen shows them all, up to eight)
  const ks = f.ks.cards.slice(-(s.w < 600 ? 3 : 8))
  return (
    <div className="relative overflow-hidden" style={{ height: s.line, borderTop: rule ? RULE : undefined }}>
      <span className="sr-only">{full}</span>
      <div aria-hidden data-last={`${now.who} ${now.what}`} className="absolute inset-y-0 left-0" style={{ right: side ? sideWidth ?? '46%' : ks.length ? s.pr + ks.length * (s.kw + 6) : s.pr - s.lp }}>
        {turn < 1 && line(was, -turn, 1, 1)}
        {alone < 1 && line(now, 1 - turn - alone, what, back)}
        {alone > 0 && <span className="absolute inset-0 flex items-center" style={{ padding: `0 ${s.lp}px`, transform: alone < 1 ? `translateY(${((1 - alone) * 100).toFixed(1)}%)` : undefined }}><span className="line-clamp-2 font-medium" style={{ fontSize: s.what, lineHeight: 1.35 }}>{now.back}</span></span>}
      </div>
      {ks.length > 0 && (
        <span aria-hidden className="absolute flex" style={{ right: side ? '47%' : s.pr, top: (s.line - s.kh) / 2, gap: 6 }}>
          {ks.map((called, i) => {
            const newest = i === ks.length - 1, up = newest ? f.ks.up : 0
            return <span key={i} className="relative block overflow-hidden" style={{ width: s.kw, height: s.kh, borderRadius: s.r, background: 'var(--board-slot)' }}><span className="absolute inset-0 flex" style={{ transform: up ? `translateY(${(up * 104).toFixed(1)}%)` : undefined }}><KCard called={called} size="m" style={{ width: s.kw, height: s.kh, borderRadius: s.r, fontSize: s.kf, color: newest ? 'var(--board-lit)' : undefined }} /></span></span>
          })}
        </span>
      )}
      {side}
    </div>
  )
}

/** The whole board. `head`: its top line (LIVE and where, or the date of a finished game). */
export function ScoreBoard({ s, f, teams, head, bases, last, side, sideWidth, finished, word, children, className, style }: {
  s: BoardSize; f: Frame; teams: readonly [BoardTeam, BoardTeam]; head: ReactNode
  /** who is on base, in words (「二壘 陳奎佑」); the last play as a whole sentence, and in the board's short words */
  bases: string; last: string; side?: ReactNode; sideWidth?: number; finished?: boolean; word?: string; children?: ReactNode; className?: string; style?: CSSProperties
}) {
  const beside = s.layout === 'side'
  return (
    <div data-board data-board-layout={s.layout} className={cx('relative isolate overflow-hidden', className)} style={{ background: 'var(--board)', color: 'var(--board-ink)', ...style }}>
      <div className="flex items-center" style={{ height: s.head, gap: s.headF * 1.1, padding: `0 ${s.headP}px`, fontSize: s.headF, color: SOFT }}>{head}</div>
      <div className={cx(beside && 'flex')} style={{ borderTop: RULE, paddingLeft: s.inset || undefined }}>
        <div className="shrink-0" style={{ width: beside ? s.faceW : undefined }}><FaceOff s={s} f={f} teams={teams} bases={bases} finished={finished} word={word} /></div>
        <div className="min-w-0 flex-1" style={beside ? { borderLeft: RULE } : undefined}>
          <LineScore s={s} f={f} teams={teams} rule={!beside} />
          <LastLine s={s} f={f} side={side} sideWidth={sideWidth} full={last} />
        </div>
      </div>
      {children}
    </div>
  )
}
export type { Half2 }

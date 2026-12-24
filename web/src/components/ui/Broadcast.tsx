import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { Card } from './Card'
import { BattedBall } from './BattedBall'
import { PlayMark, PlayRow, ScoreFigure } from './PlayRow'
import { EdgeFade } from './ScrollFade'
import { EASE } from '../motion/Reveal'
import { usePrefersReducedMotion } from '../../hooks/useMediaQuery'
import { endWord } from '../../data/boardPlay'
import { itemText, scoredItem, type FeedHalf, type FeedItem, type Score2 } from '../../data/broadcast'
import { cx } from '../../lib/format'
import { kmhText, speedClass } from '../../data/speeds'

/** 全部 / 得分 (MLB's Scoring Plays) / 安打 */
export type FeedFilter = 'all' | 'runs' | 'hits'
const FILTERS: Array<{ value: FeedFilter; label: string }> = [{ value: 'all', label: '全部' }, { value: 'runs', label: '得分' }, { value: 'hits', label: '安打' }]
const readFilter = (key?: string): FeedFilter => { if (!key) return 'all'; try { const v = localStorage.getItem(key); return v === 'runs' || v === 'hits' ? v : 'all' } catch { return 'all' } }
const keepFilter = (key: string | undefined, f: FeedFilter) => { if (!key) return; try { localStorage.setItem(key, f) } catch { /* storage unavailable */ } }
const passes = (it: FeedItem, f: FeedFilter) => f === 'all' || (f === 'runs' ? scoredItem(it) : it.kind === 'pa' && it.hit)

const PILL = 'shrink-0 h-11 min-w-11 px-2.5 inline-flex items-center justify-center rounded-[12px] text-[14px] font-bold tabular-nums whitespace-nowrap transition-colors motion-reduce:transition-none'
const pill = (on: boolean) => cx(PILL, 'cursor-pointer', on ? 'bg-ink text-bg' : 'bg-[var(--photo-pale)] text-ink hover:bg-surface-3')
const halfShort = (h: Pick<FeedHalf, 'inning' | 'half'>) => `${h.inning}${h.half === 'top' ? '上' : '下'}`

/**
 * 文字轉播 (data/broadcast.ts buildFeed), in the 2026-12-24 art direction: half-innings newest first, a play a row — who, what in the
 * board's short words, who came home, the score after it —; a row opens to every pitch with the count after it, where the ball
 * went and the whole sentence. A row of half-inning chips jumps to any half. 全部／得分／安打 filters. 即時比分 (the current half and
 * the one before it open, the halves still to come dashed: `innings`; the plate appearance in progress has its own card over it:
 * `up={false}`) and the game page's 文字轉播 tab (`allOpen`) use it. `storageKey` remembers the filter for this viewer; `head` stands
 * in place of the card's title.
 */
export function Broadcast({ halves, weTop, theirs = '對手', allOpen = false, storageKey, innings, quiet = false, up = true, head, className, bodyClassName }: {
  halves: FeedHalf[]; weTop: boolean
  /** whose runs a half they batted were (隊內賽: the side's name) */
  theirs?: string
  allOpen?: boolean; storageKey?: string
  /** 即時比分: regulation, for the halves still to come */
  innings?: number
  /** nothing new for a while (/live): the light of the plate appearance in progress stops blinking */
  quiet?: boolean
  /** a row for the plate appearance in progress */
  up?: boolean; head?: ReactNode; className?: string; bodyClassName?: string
}) {
  const [filter, setFilter] = useState<FeedFilter>(() => readFilter(storageKey))
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const [openPA, setOpenPA] = useState<Record<string, boolean>>({})
  const reduced = usePrefersReducedMotion()
  const pick = (f: FeedFilter) => { setFilter(f); keepFilter(storageKey, f) }
  const newest = [...halves].reverse()
  // (得分 keeps a half the timeline could not follow whenever it scored: its summary has the runs, its rows only partly; without a
  // row for the plate appearance in progress its runner plays have rows of their own)
  const row = (it: FeedItem) => (up ? !(it.kind === 'event' && it.during) : it.kind !== 'live')
  const visible = (f: FeedFilter) => newest.map((h) => ({ h, items: [...h.items].reverse().filter((it) => row(it) && passes(it, f)) }))
    .filter((x) => f === 'all' || x.items.length || (f === 'runs' && !x.h.followed && x.h.runs > 0))
  const shown = visible(filter)
  const empty = !halves.some((h) => h.items.length)
  // the score when each half ended (the away side bats in the top halves)
  const after = new Map<string, Score2>()
  halves.reduce((sc, h) => { const next = h.half === 'top' ? { ...sc, away: sc.away + h.runs } : { ...sc, home: sc.home + h.runs }; after.set(h.key, next); return next }, { away: 0, home: 0 })
  // the half-inning chips: every half so far, then (即時比分) the rest of regulation, dashed
  const last = halves.at(-1)
  const upcoming: Array<{ inning: number; half: 'top' | 'bottom' }> = []
  if (innings && last) for (let i = last.inning; i <= innings; i++) for (const half of ['top', 'bottom'] as const) if (i * 2 + (half === 'bottom' ? 1 : 0) > last.inning * 2 + (last.half === 'bottom' ? 1 : 0)) upcoming.push({ inning: i, half })
  const jump = (h: FeedHalf) => {
    setToggled((t) => ({ ...t, [h.key]: true }))
    // a half the filter hides comes back under 全部
    if (!shown.some((x) => x.h.key === h.key)) pick('all')
    window.requestAnimationFrame(() => document.getElementById(`feed-${h.key}`)?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }))
  }
  return (
    <Card title={head ? undefined : '文字轉播'} label={head ? '文字轉播' : undefined} still className={cx('@container/feed', className)} bodyClassName={cx('!pb-3', head ? '!pt-3 md:!pt-4' : '', bodyClassName)}>
      {head}
      <div className="flex flex-col gap-1.5 @min-[560px]/feed:flex-row @min-[560px]/feed:justify-between @min-[560px]/feed:gap-3">
        {!empty && halves.length > 1 && (
          <HalfRow now={last && !last.done ? last.key : ''}>
            {halves.map((h) => <button key={h.key} type="button" onClick={() => jump(h)} aria-label={`跳到${h.title.split(' ')[0]}`} aria-current={!h.done || undefined} className={pill(!h.done)}>{halfShort(h)}</button>)}
            {upcoming.map((u) => <span key={`${u.inning}${u.half}`} aria-hidden className={cx(PILL, 'text-ink-2 border border-dashed border-[#b9b9c0]')}>{halfShort(u)}</span>)}
          </HalfRow>
        )}
        {!empty && (
          <div className="flex gap-[5px] shrink-0" role="group" aria-label="篩選文字轉播">
            {FILTERS.map((f) => <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => pick(f.value)} className={pill(filter === f.value)}>{f.label}</button>)}
          </div>
        )}
      </div>
      {empty ? <p className="py-7 text-[14px] text-ink-2">比賽開始，還沒有打席</p>
        : !shown.length ? <p className="py-7 text-[14px] text-ink-2">{filter === 'hits' ? '還沒有安打' : '還沒有得分'}</p>
        : shown.map(({ h, items }, n) => {
          const open = toggled[h.key] ?? (allOpen || filter !== 'all' || n < 2)
          const end = h.done ? after.get(h.key) : undefined
          // (the runs stand at the end of the line; on a phone the rest has a line of its own once the half is open)
          const rest = h.done ? h.summary?.replace(/^\d+ 分・/, '') : undefined
          return (
            <section key={h.key} id={`feed-${h.key}`} aria-label={h.title} className="scroll-mt-[var(--game-pin,calc(136px-var(--bars-top)))]">
              <button type="button" aria-expanded={open} onClick={() => setToggled((t) => ({ ...t, [h.key]: !open }))} className="w-full flex items-baseline gap-3 pt-5 pb-2 text-left cursor-pointer">
                <span className="sr-only">{h.title}</span>
                <span aria-hidden className="shrink-0 font-display font-bold text-[20px] leading-[1.3]"><span className="figure text-[17px] text-ink-2 mr-1.5">{h.half === 'top' ? '▲' : '▼'}</span>{h.inning}局{h.half === 'top' ? '上' : '下'}</span>
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink-2">{h.pitcher}{rest && <span className="hidden @min-[560px]/feed:inline ml-3 tabular-nums">{rest}</span>}</span>
                <span className="shrink-0 text-[14px] font-medium text-ink-2 tabular-nums">{!h.done && !h.runs ? '進行中' : `${h.side === 'opp' ? `${theirs} ` : ''}${h.runs} 分`}</span>
                {end && <ScoreFigure score={end} size="text-[17px]" label={`${h.title.split(' ')[0]}結束`} />}
                <ChevronDown aria-hidden className={cx('size-4 -mr-1 self-center shrink-0 text-ink-2 transition-transform motion-reduce:transition-none', open && 'rotate-180')} />
              </button>
              {open && rest && <p className="@min-[560px]/feed:hidden -mt-1 pb-2 text-[14px] text-ink-2 tabular-nums">{rest}</p>}
              {h.dueUp && <p className="pb-2 text-[14px] text-ink-2">準備上場<span className="ml-2 font-medium text-ink">{h.dueUp}</span></p>}
              {open && (
                <ul className="m-0 p-0 list-none">
                  <AnimatePresence initial={false}>
                    {items.map((it) => (
                      <motion.li key={it.key} initial={reduced ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} transition={{ duration: 0.32, ease: EASE }} className="border-t border-border-strong overflow-clip">
                        <Item it={it} weTop={weTop} quiet={quiet} open={!!openPA[it.key]} onToggle={() => setOpenPA((o) => ({ ...o, [it.key]: !o[it.key] }))} />
                      </motion.li>
                    ))}
                  </AnimatePresence>
                  {/* (between halves the header already says who is up) */}
                  {!items.length && !h.dueUp && <li className="border-t border-border-strong py-3 text-[14px] text-ink-2">{filter === 'runs' && !h.followed ? '這個半局沒有壘上紀錄，看不出是哪一棒得分' : '這個半局還沒有打席'}</li>}
                </ul>
              )}
            </section>
          )
        })}
    </Card>
  )
}

/** The row of half-innings: fading where it goes on, and opened on the half being played (on a phone it always stood at 1上). */
function HalfRow({ now, children }: { now: string; children: ReactNode }) {
  const box = useRef<HTMLElement>(null), [past, setPast] = useState({ left: false, right: false })
  const look = () => { const el = box.current; if (!el) return; const left = el.scrollLeft > 4, right = el.scrollWidth - el.clientWidth - el.scrollLeft > 4; setPast((p) => (p.left === left && p.right === right ? p : { left, right })) }
  useLayoutEffect(() => {
    const el = box.current, chip = el?.querySelector<HTMLElement>('[aria-current]')
    // (the row only, never the page; 48: clear of the fade)
    if (el && chip) { const a = el.getBoundingClientRect(), b = chip.getBoundingClientRect(); if (b.right > a.right - 48) el.scrollLeft += b.right - a.right + 48; else if (b.left < a.left + 48) el.scrollLeft += b.left - a.left - 48 }
    look()
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(look)
    ro.observe(el)
    return () => ro.disconnect()
  }, [now])
  return (
    <div className="relative min-w-0 -mr-[var(--card-x)] @min-[560px]/feed:mr-0">
      {/* (4 px of its own round the chips: the ring of the one with the keyboard on it) */}
      <nav ref={box} aria-label="跳到某一局" onScroll={look} className="flex gap-[5px] overflow-x-auto overscroll-x-contain -my-1 py-1 -ml-1 pl-1 pr-[var(--card-x)] @min-[560px]/feed:pr-1 [scrollbar-width:none]">{children}</nav>
      <EdgeFade side="left" show={past.left} /><EdgeFade show={past.right} />
    </div>
  )
}

const Outs = ({ n }: { n: number }) => <span className="shrink-0 text-[14px] text-ink-2 whitespace-nowrap tabular-nums">{n} 出局</span>

function Item({ it, weTop, quiet, open, onToggle }: { it: FeedItem; weTop: boolean; quiet: boolean; open: boolean; onToggle: () => void }) {
  if (it.kind === 'live') {
    return (
      <PlayRow it={it} weTop={weTop} mark={<PlayMark it={it} />}
        right={<span className="flex items-center gap-2"><span className="figure text-[20px] font-bold leading-none tabular-nums" aria-label={`球數 ${it.count}`}>{it.count}</span><span aria-hidden className="relative inline-flex size-2">{!quiet && <span className="absolute inset-0 rounded-full bg-[var(--critical)] opacity-60 animate-ping motion-reduce:animate-none" />}<span className={cx('relative size-2 rounded-full', quiet ? 'bg-[var(--border-strong)]' : 'bg-[var(--critical)]')} /></span></span>} />
    )
  }
  const right = 'outs' in it && it.outs ? <Outs n={it.outs} /> : undefined
  if (it.kind !== 'pa') return <PlayRow it={it} weTop={weTop} mark={<PlayMark it={it} />} right={right} />
  return <PlayRow it={it} weTop={weTop} mark={<PlayMark it={it} />} right={right} open={open} onToggle={hasDetail(it) ? onToggle : undefined}><PaDetail it={it} /></PlayRow>
}

type PaItem = Extract<FeedItem, { kind: 'pa' }>
const ballOf = (it: PaItem) => (it.ball && (it.ball.loc || it.ball.traj) ? it.ball : undefined)
/** Whether a play has more to show when it is opened. */
export const hasDetail = (it: FeedItem): it is PaItem => it.kind === 'pa' && (it.pitches.length > 0 || !!it.pitcher || !!ballOf(it) || it.plays.length > 0)
/** A plate appearance opened: every pitch with the count after it, where the ball went, the whole sentence, and who pitched. */
export function PaDetail({ it }: { it: PaItem }) {
  const ball = ballOf(it)
  return (
    <div className="flex flex-col gap-2 pb-3.5 pl-11">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <Pitches it={it} />
        {ball && <BattedBall loc={ball.loc} traj={ball.traj} quality={ball.quality} className="ml-auto flex items-end gap-3" />}
      </div>
      <p className="text-[14px] leading-[1.5] text-ink-2">{itemText(it)}</p>
      {it.plays.map((p, i) => <p key={i} className="text-[14px] leading-[1.5] text-ink-2">{p}</p>)}
      {it.pitcher && <p className="text-[14px] leading-[1.5] text-ink-2">投手<span className="ml-2 text-ink font-medium">{it.pitcher}</span></p>}
    </div>
  )
}

const BAR: Record<string, string> = { B: '#2f9e5f', HP: '#2f9e5f', S: '#d99a2b', CS: '#d99a2b', SS: '#d99a2b', F: '#d99a2b', T: '#d99a2b' }
const SHORT: Record<string, string> = { B: '壞球', S: '好球', CS: '看好球', SS: '揮空', F: '界外', T: '擦棒', HP: '觸身球', IP: '擊出', CI: '捕手妨礙' }
/** Every pitch of it, with the count after each and how it ended under the last, and its speed when one was measured. */
function Pitches({ it }: { it: PaItem }) {
  if (!it.pitches.length) return null
  const measured = it.pitches.some((p) => p.kmh), end = endWord({ result: it.result })
  return (
    <span role="img" aria-label={`${it.pitches.length} 球：${it.pitches.map((p) => `${p.word} ${p.count}${p.kmh ? ` ${p.kmh} 公里` : ''}`).join('、')}`} className="flex flex-wrap gap-x-1.5 gap-y-2.5 min-w-0">
      {it.pitches.map((p, i) => {
        const over = i === it.pitches.length - 1, word = SHORT[p.code] ?? p.word
        return (
          <span key={p.n} className="block min-w-[52px] border-t-[3px] pt-[5px]" style={{ borderTopColor: BAR[p.code] ?? 'var(--ink)' }}>
            <span className="block text-[14px] leading-[1.3] font-medium whitespace-nowrap">{word}</span>
            <span className={cx('block leading-[1.25] font-bold whitespace-nowrap', over ? 'text-[14px] pt-0.5' : 'figure text-[17px]')}>{over ? (end === word ? '上一壘' : end) : p.count}</span>
            {measured && <span className={cx('block figure text-[14px] leading-[1.3] tabular-nums', p.kmh ? speedClass(p.kmh) || 'text-ink-2' : 'text-ink-2')} title={p.kmh ? kmhText(p.kmh) : undefined}>{p.kmh ?? '未測'}</span>}
          </span>
        )
      })}
    </span>
  )
}

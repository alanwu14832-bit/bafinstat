/**
 * Post-game editing that looks like 紀錄比賽: every plate appearance is a row; tapping one opens it with the same
 * pitch pad, result chips and batted-ball picker used while recording. Changes stay in the editor until 儲存修改.
 */
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { parseSpeedsText, speedsText } from '../../data/speeds'
import { AlertTriangle, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, List, Plus, Trash2 } from 'lucide-react'
import { Button } from './Button'
import { Input } from './Input'
import { Select } from './Select'
import { PlayerSelect } from './PlayerSelect'
import { PitchChips, PitchPlays } from './PlayByPlay'
import { cx } from '../../lib/format'
import { isNoBatter, isPlaced, isUnfinished, missingBattedBallTag, type OutAt, OPP_BATS_LABEL, OPP_HAND_LABEL, pinchMark, POSITION_BY_NUMBER, POSITIONS, posNum, type BattingPA, type OppBats, type OppHand, type PitchingPA } from '../../data/types'
import { count, impliedResult, missingBattedBall, type Base } from '../../record/model'
import { AdvChoice, BallFirst, BattedBallPicker, chipBtn, NO_BATTED_BALL, OutAtChips, PitchPad, ResultChips, type ExtraBases } from '../../record/widgets'
import { applyRunEvent, basePath, rowName, RUN_EVENTS, runEnding, toggleBase, undoRunStep, withResult, type RunEvent } from '../../record/paEdit'
import { errAdvanceErrors, errorsOf, errorsText, FIELD_POSITIONS, oppErrorList, ourDoubledResult, setOurErrorCount, theirDoubledResult, UNKNOWN_FIELDER } from '../../data/errors'
import { ErrorFielderPicker } from './ErrorFielderPicker'
import { batterEndFor, batterOutMark, inningsOf, isBatterOutMark, midOf, OUT_PLAYS, placedBases, type End, type Step } from '../../record/timeline'
import { inferResult, type BallFacts } from '../../record/infer'
import { balksIn, playLabel } from '../../data/plays'
import { parseTiebreakBases } from '../../record/tiebreak'
import { needsOutOnBase } from '../../data/audit'

// 棒次 1–12 (a 友誼賽 order can be up to 12)
const ORDER_OPTS = [{ value: '', label: '—' }, ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `第 ${i + 1} 棒` }))]

export type PaSide = 'bat' | 'pit'
type AnyPA = BattingPA | PitchingPA
const isBat = (side: PaSide, _pa: AnyPA): _pa is BattingPA => side === 'bat'

const OUT_CODE_SET = new Set(['I', 'II', 'III'])
const CODE_LABEL: Record<string, string> = { I: '1 出局', II: '2 出局', III: '3 出局', L: '殘壘', R: '得分', ER: '自責分' }
const whoOf = (side: PaSide, p: AnyPA) => {
  if (isBat(side, p)) return `${p.order ? `第 ${p.order} 棒 ` : ''}${p.batter || '（未填打者）'}`
  const q = p as PitchingPA
  return `對方 ${q.oppBatter || (q.oppOrder ? `第 ${q.oppOrder} 棒` : '打者')}`
}
const BASE_ZH: Record<number, string> = { 1: '一壘', 2: '二壘', 3: '三壘' }
/** 「SS（王鼎鈞）」: a position with whoever stood there (P: the row's pitcher), when known */
export const namedPos = (pos: string, who?: string) => (who ? `${pos}（${who}）` : pos)
/** Our errors on an opponent plate appearance, the result's own (a 失誤 at its 落點) included, each with who erred */
/** who stood at a position when we fielded an inning (`index`: that opponent row; `nth`: that row's nth error there) */
type FielderAt = (inning: number, pos: string, index?: number, nth?: number) => string | undefined
const ourErrorsText = (p: PitchingPA, fielderAt?: FielderAt, index?: number) => {
  const e = errorsOf(p)
  // (the nth error at a position: a change in the middle of that plate appearance can put two players there)
  const all = [...e.positions.map((pos, j) => namedPos(pos, pos === 'P' ? p.pitcher : fielderAt?.(p.inning, pos, index, e.positions.slice(0, j).filter((x) => x === pos).length))), ...Array.from({ length: e.unknown }, () => '不明')]
  return all.length ? `失誤 ${all.join('、')}` : ''
}
const extrasOf = (side: PaSide, p: AnyPA, fielderAt?: FielderAt, index?: number) => [...(isBat(side, p)
  ? [p.runner && `代跑 ${p.runner}`, p.sb && `盜壘 ${p.sb}`, p.cs && `盜壘失敗 ${p.cs}`, p.advOnError && `失誤進壘 ${p.advOnError}`, p.baserunningOuts && `跑壘失誤 ${p.baserunningOuts}`, p.outOnBase - (p.baserunningOuts ?? 0) > 0 && `壘上出局 ${p.outOnBase - (p.baserunningOuts ?? 0)}`, p.rbi && `打點 ${p.rbi}`, p.errors?.length && `對方失誤 ${errorsText(p.errors)}`]
  : [(p as PitchingPA).oppBats && OPP_BATS_LABEL[(p as PitchingPA).oppBats!], (p as PitchingPA).runner && pinchMark((p as PitchingPA).runner!), ourErrorsText(p as PitchingPA, fielderAt, index), (p as PitchingPA).sba && `被盜 ${(p as PitchingPA).sba}`, p.cs && `阻殺 ${p.cs}`, (p as PitchingPA).wp && `暴投 ${(p as PitchingPA).wp}`, (p as PitchingPA).pb && `捕逸 ${(p as PitchingPA).pb}`, (p as PitchingPA).pk && `牽制出局 ${(p as PitchingPA).pk}`, (p as PitchingPA).rbi && `打點 ${(p as PitchingPA).rbi}`]
), balksIn(p.events) && `投手犯規 ${balksIn(p.events)}`].filter(Boolean).join('・')

/* ------------------------------------------------------------------ list */
const PLACED_CHOICES = [{ v: '12', l: '一、二壘' }, { v: '2', l: '二壘' }, { v: '123', l: '滿壘' }]
/** 「＋ 突破僵局跑者」 on an extra inning's header: pick the bases, then 加上. */
function AddPlaced({ onAdd }: { onAdd: (bases: Base[]) => void }) {
  const [open, setOpen] = useState(false)
  const [bases, setBases] = useState('12')
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="ml-auto h-9 pointer-fine:h-7 px-2 text-[11px] font-medium text-ink-2 hover:text-ink underline underline-offset-2 cursor-pointer">＋ 突破僵局跑者</button>
  return (
    <span className="basis-full flex items-center gap-1.5 flex-wrap pt-1" role="group" aria-label="突破僵局跑者放哪幾壘">
      <span className="text-[11px] text-ink-2">放哪幾壘：</span>
      {PLACED_CHOICES.map((c) => <button key={c.v} type="button" aria-pressed={bases === c.v} onClick={() => setBases(c.v)} className={cx(chipBtn(bases === c.v), 'h-9 pointer-fine:h-8 px-2.5 text-[12px]')}>{c.l}</button>)}
      <Button size="sm" variant="primary" onClick={() => { onAdd(parseTiebreakBases(bases)); setOpen(false) }}>加上</Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>取消</Button>
    </span>
  )
}

export function PaList({ side, rows, flags, onOpen, onInsert, extraInnings, onAddPlaced, onAddRelief, fielderAt, outsDuring }: { side: PaSide; rows: AnyPA[]; flags: Map<number, string[]>; /** runner row → the plate appearance he was put out during (record/timeline outsDuring) */ outsDuring?: Map<number, number>; onOpen: (i: number) => void; onInsert: (at: number) => void; /** (their plate appearances) add a 換投後未面對打者 row at the end of an inning */ onAddRelief?: (inning: number) => void; /** the innings that can be extra innings (record/tiebreak extraInnings) */ extraInnings?: Set<number>; /** 突破僵局 runners in front of an extra inning */ onAddPlaced?: (inning: number, bases: Base[]) => void; /** who stood at a position when we fielded an inning: 「失誤 SS（王鼎鈞）」 */ fielderAt?: FielderAt }) {
  let last = -1
  // the base each 突破僵局 runner was put on
  const placedAt: Record<number, number> = {}
  if (rows.some(isPlaced)) for (const idx of inningsOf(rows).values()) Object.assign(placedAt, placedBases(rows, idx))
  const hasPlaced = (inning: number) => rows.some((r) => r.inning === inning && isPlaced(r))
  // 只看缺落點／軌跡: the batted balls still to fill in
  const missing = rows.flatMap((r, i) => (missingBattedBall(r).length ? [i] : []))
  const [onlyMissing, setOnlyMissing] = useState(false)
  const shown = onlyMissing && missing.length ? new Set(missing) : null
  return (
    <>
    {missing.length > 0 && (
      <label className="flex items-center gap-2 text-[12px] text-ink-2 min-h-9 pointer-fine:min-h-7 cursor-pointer w-fit">
        <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} className="size-4 accent-[var(--ink)]" />
        只看缺落點／軌跡的打席（{missing.length}）
      </label>
    )}
    <div className="border border-border rounded-[var(--radius-sm)] overflow-hidden">
      {rows.length === 0 && <div className="px-3 py-6 text-center text-[13px] text-muted">沒有打席</div>}
      <ul>
        {rows.map((p, i) => {
          if (shown && !shown.has(i)) return null
          const header = p.inning !== last
          last = p.inning
          const extra = extrasOf(side, p, fielderAt, i)
          const pitcher = !isBat(side, p) ? (p as PitchingPA).pitcher : ''
          return (
            <Fragment key={i}>
              {header && <li className="px-3 py-1.5 bg-surface-2/60 text-[11px] font-medium text-muted border-t border-border first:border-t-0 tnum flex items-center gap-2 flex-wrap">
                <span>第 {p.inning || '?'} 局・{side === 'bat' ? '我隊進攻' : '對方進攻'}</span>
                {onAddPlaced && extraInnings?.has(p.inning) && !hasPlaced(p.inning) && <AddPlaced onAdd={(b) => onAddPlaced(p.inning, b)} />}
                {side === 'pit' && onAddRelief && <button type="button" onClick={() => onAddRelief(p.inning)} title="換投後、還沒面對打者就讓壘上跑者出局（牽制、阻殺）：這個出局算他的" className="ml-auto h-9 pointer-fine:h-7 px-2 text-[11px] font-medium text-ink-2 hover:text-ink cursor-pointer">＋ 換投後出局的投手</button>}
              </li>}
              <li className="border-t border-border first:border-t-0">
                <button type="button" onClick={() => onOpen(i)} className="w-full text-left px-3 py-2.5 flex items-center gap-3 hover:bg-surface-2/60 cursor-pointer" aria-label={`修改第 ${i + 1} 個打席：${whoOf(side, p)} ${p.result || '沒有結果'}`}>
                  <span className="w-6 shrink-0 text-[11px] text-muted tnum text-right">{i + 1}</span>
                  <span className="min-w-0 flex-1 flex flex-col gap-1">
                    <span className="flex items-center gap-2 flex-wrap text-[13px]">
                      {isPlaced(p) && <span className="text-ink-2">突破僵局・{placedAt[i] ? BASE_ZH[placedAt[i]] : ''}</span>}
                      <span className="font-medium text-ink">{isPlaced(p) && isBat(side, p) ? (p.runner || p.batter || '（未填）') : whoOf(side, p)}</span>
                      {isBat(side, p) && p.pos && <span className="text-[11px] text-muted">{p.pos}</span>}
                      {pitcher && <span className="text-[11px] text-muted">投手 {pitcher}</span>}
                      {!isPlaced(p) && <span className={cx('font-semibold', p.result ? 'text-ink' : 'text-critical-text')}>{p.result || '沒有結果'}</span>}
                      {isNoBatter(p) && <span className="text-[11px] text-muted">不算打席</span>}
                      {p.code && (() => {
                        // the out code on a runner's own row, though he was put out later: say where (第 11 打席壘死)
                        const later = OUT_CODE_SET.has(p.code) ? outsDuring?.get(i) : undefined
                        return <span title={later !== undefined ? `出局記在被刺殺的人自己這一格（紀錄表的寫法）；實際是在第 ${later + 1} 個打席出局` : undefined} className="text-[11px] px-1.5 h-5 inline-flex items-center rounded-[4px] bg-surface-2 text-ink-2">{later !== undefined ? `第 ${later + 1} 打席壘死・${CODE_LABEL[p.code]}` : CODE_LABEL[p.code] ?? p.code}</span>
                      })()}
                      {/* the runners put out during this plate appearance (their out codes are on their own rows) */}
                      {outsDuring && [...outsDuring].filter(([, at]) => at === i).map(([row]) => rows[row] && (
                        <span key={row} className="text-[11px] px-1.5 h-5 inline-flex items-center rounded-[4px] bg-surface-2 text-ink-2">{rowName(side, rows[row])} 壘死{rows[row].code && CODE_LABEL[rows[row].code!] ? `・${CODE_LABEL[rows[row].code!]}` : ''}</span>
                      ))}
                      {missingBattedBall(p).length > 0 && <span title={`這個擊球還沒記${missingBattedBall(p).join('、')}（可以先儲存，之後再補）`} className="text-[11px] px-1.5 h-5 inline-flex items-center rounded-[4px] border border-[color-mix(in_srgb,var(--warning)_55%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-ink">{missingBattedBallTag(missingBattedBall(p))}</span>}
                      {flags.has(i) && <span title={flags.get(i)!.join('\n')} className="inline-flex items-center gap-1 text-[11px] text-warning-text"><AlertTriangle className="size-3.5" />{flags.get(i)!.length}</span>}
                    </span>
                    <span className="flex items-center gap-2 flex-wrap text-[11px] text-muted">
                      {(p.outsBefore !== undefined || p.basesBefore) && <span className="tnum">{[p.outsBefore !== undefined && `${p.outsBefore} 出局`, p.basesBefore && `壘上 ${p.basesBefore}`].filter(Boolean).join('・')}</span>}
                      <PitchChips pitches={p.pitches} speeds={p.speeds} />
                      {extra && <span>{extra}</span>}
                    </span>
                  </span>
                  <ChevronRight className="size-4 text-muted shrink-0" />
                </button>
              </li>
            </Fragment>
          )
        })}
      </ul>
      <div className="px-2 py-2 border-t border-border">
        <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => onInsert(rows.length)}>在最後新增一個打席</Button>
      </div>
    </div>
    </>
  )
}

/* ------------------------------------------------------------------ one plate appearance */
function Stepper({ label, value, onChange, max }: { label: string; value: number; onChange: (v: number) => void; max?: number }) {
  return (
    <div className="inline-flex items-center gap-1.5 text-[13px]">
      <span className="text-ink-2 min-w-[3.5rem]">{label}</span>
      <button type="button" aria-label={`${label}減一`} onClick={() => onChange(Math.max(0, value - 1))} className="size-9 pointer-fine:size-8 rounded-[6px] border border-border hover:bg-surface-2 cursor-pointer">−</button>
      <span className="tnum font-semibold w-5 text-center" aria-label={`${label} ${value}`}>{value}</span>
      <button type="button" aria-label={`${label}加一`} onClick={() => onChange(max !== undefined ? Math.min(max, value + 1) : value + 1)} className="size-9 pointer-fine:size-8 rounded-[6px] border border-border hover:bg-surface-2 cursor-pointer">＋</button>
    </div>
  )
}
/** Scroll the nearest scrolling ancestor so `el` sits just below that container's sticky header (the sheet title). */
function scrollBelowHeader(el: HTMLElement) {
  let box = el.parentElement
  while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement
  const target = box ?? document.scrollingElement
  if (!target) return
  const header = box ? [...box.children].find((c) => getComputedStyle(c).position === 'sticky') : null
  const top = header ? header.getBoundingClientRect().bottom : box ? box.getBoundingClientRect().top : 0
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  target.scrollBy?.({ top: el.getBoundingClientRect().top - top - 12, behavior: reduce ? 'auto' : 'smooth' })
}
const Section = ({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <div className="flex items-start gap-2 min-h-7"><span className="text-[12px] font-medium text-ink-2 whitespace-nowrap leading-7">{title}</span>{aside}</div>
    {children}
  </section>
)

/** 一安 1B → 失誤進壘 2B → 盜壘 3B → 得分 */
function RunPath({ pa }: { pa: BattingPA }) {
  const steps = basePath(pa)
  return (
    <span className="inline-flex items-center gap-1 flex-wrap text-[12px]">
      {steps.map((st, i) => (
        <Fragment key={i}>
          {i > 0 && <ChevronRight className="size-3.5 text-muted" />}
          <span className={cx('inline-flex items-center gap-1 h-6 px-2 rounded-[6px] border', st.end === 'run' ? 'border-[color-mix(in_srgb,var(--good)_45%,transparent)] text-ink' : st.end === 'out' ? 'border-[color-mix(in_srgb,var(--critical)_40%,transparent)] text-critical-text' : 'border-border text-ink-2')}>
            {st.label}{st.base && st.base < 4 ? <span className="text-muted tnum">{st.base}B</span> : null}
          </span>
        </Fragment>
      ))}
    </span>
  )
}
const runBtn = (out?: boolean, on?: boolean) => cx('h-9 pointer-fine:h-8 px-2.5 rounded-[6px] border text-[12px] font-medium cursor-pointer', on ? 'border-ink bg-ink text-bg' : cx('border-border bg-surface hover:bg-surface-2', out && 'text-critical-text'))
/** The 紀錄比賽 runner menu, applied to one row. */
function RunButtons({ pa, onChange, label }: { pa: BattingPA; onChange: (pa: BattingPA) => void; label: string }) {
  const ending = runEnding(pa)
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${label} 的跑壘`}>
      {RUN_EVENTS.map((e) => {
        // 牽制出局 and 壘死 are the same out on the bases in the data; it shows as 壘死
        const on = e.ev === ending
        return <button key={e.ev} type="button" aria-pressed={e.ev === 'sb' || e.ev === 'err' ? undefined : on} onClick={() => onChange(applyRunEvent(pa, e.ev as RunEvent))} className={runBtn(e.out, on)}>{e.label}</button>
      })}
      {basePath(pa).length > 1 && <button type="button" onClick={() => onChange(undoRunStep(pa))} className={cx(runBtn(), 'text-ink-2')}>復原上一步</button>}
    </div>
  )
}
/** Tap to add one, − to take one away (暴投 ×2). */
function CountButton({ label, value, onChange, sub }: { label: string; value: number; onChange: (v: number) => void; /** shown after the label, lighter (who stands at that position) */ sub?: string }) {
  return (
    <span className="inline-flex items-center rounded-[6px] border border-border bg-surface overflow-hidden">
      <button type="button" onClick={() => onChange(value + 1)} className="h-9 pointer-fine:h-8 px-2.5 text-[12px] font-medium hover:bg-surface-2 cursor-pointer">{label}{sub && <>{' '}<span className="font-normal text-ink-2">{sub}</span></>}{value > 0 && <span className="ml-1 tnum text-ink">×{value}</span>}</button>
      {value > 0 && <button type="button" aria-label={`${label}減一`} onClick={() => onChange(value - 1)} className="h-9 pointer-fine:h-8 px-2 border-l border-border text-muted hover:text-ink hover:bg-surface-2 cursor-pointer">−</button>}
    </span>
  )
}

/** Runner plays between pitches, as 紀錄比賽 offers them (a wild pitch while we bat is the other team's). */
const PLAY_KINDS: Record<PaSide, string[]> = {
  bat: ['sb', 'di', 'wp', 'pb', 'bk', 'err', 'throw', 'advance', 'cs', 'pk', 'pocs', 'out'],
  pit: ['sb', 'di', 'wp', 'pb', 'bk', 'err', 'throw', 'advance', 'cs', 'pk', 'pocs', 'out'],
}
export interface TimelineProps {
  step: Step
  /** 代跑 for one of our runners (from this plate appearance on); absent for the opponent */
  onPinchRunner?: (row: number, name: string) => void
  pinchNames?: string[]
  /** current 代跑 of a runner's row */
  runnerOf?: (row: number) => string | undefined
  /** 對方代跑: typed (a name or jersey number) instead of picked from our players */
  pinchText?: boolean
  /** (their runners) after how many of this plate appearance's pitches his 代跑 came in (undefined: not said) */
  prAt?: { of: (row: number) => number | undefined; set: (row: number, at: number | undefined) => void }
  /** a new result moves the batter (and forces runners) through the timeline */
  onResult: (result: string) => void
  /** 先點擊球: the ball, the special calls and where the batter ended — the result is worked out (record/infer) */
  onBall: (facts: BallFacts) => void
  /** the result was worked out from the ball (and follows the runners until a chip is picked by hand): why, and the calls */
  auto: { why: string; flags: Pick<BallFacts, 'error' | 'foul' | 'groundRule'> } | null
  /** what is missing before the result can be worked out */
  ballAsk: string | null
  nameOf: (row: number) => string
  /** the man who batted on a row, not the 代跑 who took over on base (the batter's own line) */
  batterOf?: (row: number) => string
  onEnd: (who: number | 'batter', end: End) => void
  /** runner play(s) after `pitch` pitches (0 = before the first): each runner in `rows` moves up one or is out */
  onPlay: (pitch: number, kind: string, rows: number[], outAt?: OutAt) => void
  /** take back the n-th play of this plate appearance */
  onRemovePlay: (n: number) => void
  /** 趁傳進壘／失誤進壘 on the batted ball: whether `who` went further than the result alone gives (can), and how it is marked */
  throwOf: (who: number | 'batter') => { can: boolean; kind: ExtraBases | null }
  onThrow: (who: number | 'batter', kind: ExtraBases | null) => void
  /** one more base on the throw: moves him up one and marks it 趁傳進壘 */
  onThrowUp: (who: number | 'batter') => void
  /** (we bat) 壘死 rather than 出局: a runner put out by his own baserunning mistake on the play */
  runningOut?: { of: (row: number) => boolean; set: (row: number, on: boolean, outAt?: OutAt) => void }
  /** 死在哪個壘包 (undefined = not said): a runner out on the play (a 壘死, or a ball that put the batter on) and the batter put out after reaching */
  outAt?: { runner: (row: number) => { can: boolean; at?: OutAt }; setRunner: (row: number, at: OutAt) => void; batter: { can: boolean; at?: OutAt }; setBatter: (at: OutAt) => void }
  /** (we bat) the batter reached and was put out on the same play (記成壘上出局): `can` when his result put him on base;
   *  `on` 跑壘失誤（壘死）, his own baserunning mistake */
  batterMistake?: { can: boolean; on: boolean; set: (on: boolean) => void }
  /** opponent runs: earned (ER) or not (R), on the row of whoever scored; `rule` is what the rules say (record/earned.ts) */
  earned?: { of: (row: number) => boolean; rule?: (row: number) => { earned: boolean; why?: string } | undefined; toggle: (row: number) => void }
  /** why the last change was not made (it would put two runners on a base, or a fourth out) */
  notice: string | null
}
/**
 * 球速 of this plate appearance's pitches, typed in pitch order with commas (「132,,128」: the second not measured);
 * read when the field is left, so a half-typed number is not thrown away.
 */
function SpeedsField({ pitches, speeds, onChange }: { pitches: number; speeds?: Array<number | null>; onChange: (speeds: Array<number | null> | undefined) => void }) {
  const [text, setText] = useState(speedsText(speeds))
  if (!pitches) return null
  return (
    <label className="flex items-center gap-2 text-[12px] text-ink-2 flex-wrap">
      <span className="shrink-0">球速（公里）</span>
      <Input size="sm" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { const v = parseSpeedsText(text, pitches); onChange(v); setText(speedsText(v)) }}
        placeholder={Array.from({ length: Math.min(pitches, 4) }, (_, k) => (k === 1 ? '' : String(130 + k))).join(',')} aria-label="這個打席每一球的球速" inputMode="numeric" className="w-56 tnum" />
      <span className="text-[11px] text-muted">依序用逗號分開，沒測到的留空</span>
    </label>
  )
}

/** One segmented control: where someone was when this plate appearance ended. */
function EndPicker({ value, from, onPick, label, mistake, batter }: { value: End; from: number; onPick: (e: End) => void; label: string; mistake?: { on: boolean; set: (on: boolean) => void }; batter?: boolean }) {
  // a runner put out on the bases is 壘死 (the batter: 出局); whether it was his own baserunning mistake is the
  // 「自己跑壘失誤」 tick next to it (charged to him as 跑壘失誤), off for a plain force or tag
  type Opt = { v: End; l: string }
  const opts: Opt[] = [{ v: 'out', l: batter ? '出局' : '壘死' }, ...([1, 2, 3] as const).filter((b) => b >= Math.max(1, from)).map((b) => ({ v: b as End, l: `${b}B` })), { v: 'home', l: '得分' }]
  const isOn = (o: Opt) => value === o.v
  return (
    <>
    <div className="inline-flex rounded-[var(--radius-sm)] bg-surface p-0.5 gap-0.5 border border-border flex-wrap" role="group" aria-label={`${label} 這打席結束時`}>
      {opts.map((o) => (
        <button key={o.l} type="button" aria-pressed={isOn(o)} onClick={() => (o.v === 'out' && mistake ? mistake.set(false) : onPick(o.v))}
          title={o.v === 'out' && !batter ? '在壘上出局（被封殺、刺殺、觸殺）' : undefined}
          className={cx('h-9 pointer-fine:h-8 min-w-11 px-2.5 rounded-[6px] text-[12px] font-medium cursor-pointer', isOn(o) ? (o.v === 'out' ? 'bg-critical text-bg' : 'bg-ink text-bg') : cx('text-ink-2 hover:text-ink hover:bg-surface-2', o.v === 'out' && 'text-critical-text'))}>{o.l}</button>
      ))}
    </div>
      {mistake && value === 'out' && (
        <button type="button" aria-pressed={mistake.on} onClick={() => mistake.set(!mistake.on)} title="衝過頭、飛球回不去被雙殺、離壘被觸殺這種自己跑壞的才勾；被封殺、刺殺不勾"
          className={cx('h-9 pointer-fine:h-8 px-2.5 rounded-full border text-[12px] font-medium cursor-pointer inline-flex items-center gap-1.5', mistake.on ? 'border-critical text-critical-text bg-[color-mix(in_srgb,var(--critical)_10%,transparent)]' : 'border-border text-ink-2 hover:text-ink hover:bg-surface-2')}>
          <span aria-hidden className={cx('size-3.5 rounded-[3px] border inline-flex items-center justify-center text-[10px] leading-none', mistake.on ? 'border-critical bg-critical text-bg' : 'border-border')}>{mistake.on ? '✓' : ''}</span>自己跑壘失誤
        </button>
      )}
    </>
  )
}
/**
 * 跑壘（逐球）: pick when (after which pitch), who, and what happened — 第 2 球暴投, everyone moves up; 第 3 球盜壘.
 * The play lands between those pitches; the runners on base are the ones there at that moment.
 */
function PlayBuilder({ side, pitches, tl }: { side: PaSide; pitches: number; tl: TimelineProps }) {
  const { step, nameOf } = tl
  const [when, setWhen] = useState<number | null>(null)
  const [who, setWho] = useState<number[]>([])
  const t = Math.min(when ?? pitches, pitches)
  const on = midOf({ before: step.before, moves: step.moves.filter((m) => m.at <= t) })
  const picked = who.filter((r) => on.some((o) => o.row === r))
  const [hint, setHint] = useState<string | null>(null)
  // 壘死 asks which base he was put out at before it is added
  const [askOut, setAskOut] = useState<{ t: number; rows: number[] } | null>(null)
  useEffect(() => { setWho([]); setHint(null); setAskOut(null) }, [step.index, t])
  if (!step.before.length && !step.moves.length) return null
  const play = (kind: string, outAt?: OutAt) => {
    // nobody picked: the only runner, or everyone on a wild pitch / passed ball
    // a balk (投手犯規) always moves every runner
    const rows = kind === 'bk' ? on.map((o) => o.row) : picked.length ? picked : on.length === 1 || kind === 'wp' || kind === 'pb' ? on.map((o) => o.row) : []
    if (!rows.length) { setHint('先點一位跑者'); return }
    setHint(null)
    if (kind === 'out' && !outAt) { setAskOut({ t, rows }); return }
    setAskOut(null)
    tl.onPlay(t, kind, rows, outAt)
    setWho([])
  }
  const whenOpts = Array.from({ length: pitches + 1 }, (_, k) => k)
  return (
    <div className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2.5 flex flex-col gap-2.5">
      <div className="flex items-center gap-1.5 flex-wrap text-[12px]">
        <span className="text-ink-2 font-medium mr-1">什麼時候</span>
        {whenOpts.map((k) => <button key={k} type="button" aria-pressed={t === k} onClick={() => setWhen(k === pitches ? null : k)} className={cx(chipBtn(t === k), 'h-8 px-2.5 text-[12px]')}>{k === 0 ? '第一球前' : `第 ${k} 球後`}</button>)}
      </div>
      {on.length ? (
        <>
          <div className="flex items-center gap-1.5 flex-wrap text-[12px]" role="group" aria-label="哪位跑者">
            <span className="text-ink-2 font-medium mr-1">誰</span>
            {on.map((o) => {
              const sel = picked.includes(o.row)
              return <button key={o.row} type="button" aria-pressed={sel} onClick={() => setWho(sel ? picked.filter((r) => r !== o.row) : [...picked, o.row])} className={cx(chipBtn(sel), 'h-8 px-2.5 text-[12px]')}><span className="opacity-70 tnum mr-1">{o.base}B</span>{nameOf(o.row)}</button>
            })}
            {on.length > 1 && <span className="text-[11px] text-muted">可以點多位；暴投、捕逸不點就是全部跑者；投手犯規一定是全部跑者</span>}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="發生了什麼">
            {PLAY_KINDS[side].map((k) => <button key={k} type="button" onClick={() => play(k)} className={runBtn(OUT_PLAYS.has(k))}>{playLabel(k)}</button>)}
          </div>
          {askOut && (
            <div className="flex flex-wrap items-center gap-1.5">
              <OutAtChips onPick={(at) => { tl.onPlay(askOut.t, 'out', askOut.rows, at); setAskOut(null); setWho([]) }} />
            </div>
          )}
          {hint && <p role="alert" className="text-[12px] text-critical-text">{hint}</p>}
        </>
      ) : <p className="text-[12px] text-muted">{t ? `第 ${t} 球後` : '第一球前'}壘上沒有跑者</p>}
    </div>
  )
}

/** An opponent run: 自責分 (ER) or 非自責 (R); tap to switch. */
function EarnedChip({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onToggle} title="點一下切換自責／非自責"
      className={cx('h-9 pointer-fine:h-8 px-2.5 rounded-full border text-[12px] font-medium cursor-pointer', on ? 'border-border bg-surface text-ink' : 'border-[color-mix(in_srgb,var(--warning)_55%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-ink')}>
      {on ? '自責分' : '非自責分'}
    </button>
  )
}

/** Why a run is (not) earned, or that the call differs from what the rules say (made by hand, or recorded before). */
function EarnedNote({ tl, row }: { tl: TimelineProps; row: number }) {
  const rule = tl.earned?.rule?.(row)
  if (!tl.earned || !rule) return null
  const on = tl.earned.of(row)
  if (on === rule.earned) return rule.earned ? null : <span className="text-[11px] text-muted">非自責：{rule.why}</span>
  return <span className="text-[11px] text-[color-mix(in_srgb,var(--warning)_60%,var(--ink))]">依規則判定是{rule.earned ? '自責分' : `非自責分（${rule.why}）`}；目前是手動判定，確定沒錯就不用改</span>
}

/** 我隊守備失誤 folded into one button; open when the result is an error or errors are already counted. */
function OurErrors({ pa, onChange, who }: { pa: PitchingPA; onChange: (pa: AnyPA) => void; /** who stood at a position in this inning (the 登錄名單) */ who?: (pos: string) => string | undefined }) {
  const n = pa.errors?.length ?? 0
  // 失誤進壘 (on the play, or between pitches): someone of ours erred
  const errPlay = !!pa.events?.some((e) => e.kind === 'err' && (!e.play || pa.result !== '失誤'))
  // the result's own error position (a 失誤 at its 落點, 妨礙 = C)
  const ownPos = pa.result === '妨礙' ? 'C' : pa.result === '失誤' && pa.loc ? POSITION_BY_NUMBER[pa.loc] : undefined
  const doubled = ourDoubledResult(pa)
  const [open, setOpen] = useState(n > 0 || pa.result === '失誤' || errPlay)
  useEffect(() => { if (pa.result === '失誤' || errPlay) setOpen(true) }, [pa.result, errPlay])
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="self-start h-9 pointer-fine:h-8 px-3 rounded-[var(--radius-sm)] border border-dashed border-border-strong text-[12px] font-medium text-ink-2 hover:text-ink cursor-pointer">＋ 我隊守備失誤</button>
  return (
    <Section title="我隊守備失誤" aside={<span className="text-[11px] text-muted">例如一安＋左外野漏接 → 點 LF；失誤兩次就點兩下{pa.result === '失誤' ? '；打擊結果「失誤」那次用上面的「這次失誤算給」' : ''}</span>}>
      {pa.result === '失誤' && <ErrorFielderPicker loc={pa.loc} onPick={(loc) => onChange({ ...pa, loc })} name={(pos) => who?.(pos) ? <span className="font-normal opacity-70 ml-1">{who(pos)}</span> : null} ours />}
      <div className="flex flex-wrap gap-1.5">
        {FIELD_POSITIONS.map((pos) => {
          const k = (pa.errors ?? []).filter((x) => x === pos).length
          return <CountButton key={pos} label={posNum(pos)} sub={who?.(pos)} value={k} onChange={(v) => { const errors = setOurErrorCount(pa, pos, v); const nx: PitchingPA = { ...pa, errors }; if (!errors.length) delete nx.errors; onChange(nx) }} />
        })}
      </div>
      {pa.result === '失誤' && !pa.errors?.length && <p className="text-[12px] text-muted">結果是「失誤」：算一次，給「這次失誤算給」選的人；下面只點另外又失誤的。</p>}
      {doubled && <p role="alert" className="text-[12px] text-warning-text">結果「失誤」已經算給 {doubled.own}，下面又記了 {doubled.others.join('、')}，共算 {errorsOf(pa).positions.length + errorsOf(pa).unknown} 次。同一次失誤的話：在「這次失誤算給」點 {doubled.others[0]}，再把下面的 {doubled.others[0]} 按 − 減掉；真的是兩次，下面把 {doubled.own} 也點一下（就不會再提醒）。</p>}
      {ownPos && (pa.errors?.length ?? 0) < errAdvanceErrors(pa) && <p className="text-[12px] text-muted">結果「{pa.result}」那次（{ownPos}）另外算：跑者「失誤進壘」若也是 {ownPos} 失誤，點一下 {ownPos} 會算成 2 次。</p>}
      {errPlay && !pa.errors?.length && <p role="alert" className="text-[12px] text-critical-text">有跑者「失誤進壘」：請點是誰失誤（沒點不能儲存）</p>}
    </Section>
  )
}

/** 對方守備失誤 (one of our plate appearances), the mirror of OurErrors: their fielders' positions, 不知道 too. A 失誤
 *  result is counted by itself; a 失誤進壘 adds a 不知道 here that can be changed to the fielder. */
function TheirErrors({ pa, onChange }: { pa: BattingPA; onChange: (pa: AnyPA) => void }) {
  const list = oppErrorList(pa)
  const doubled = theirDoubledResult(pa)
  const [open, setOpen] = useState(list.length > 0 || pa.result === '失誤')
  useEffect(() => { if (list.length || pa.result === '失誤') setOpen(true) }, [list.length, pa.result])
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="self-start h-9 pointer-fine:h-8 px-3 rounded-[var(--radius-sm)] border border-dashed border-border-strong text-[12px] font-medium text-ink-2 hover:text-ink cursor-pointer">＋ 對方守備失誤</button>
  const set = (pos: string, v: number) => {
    const errors = [...list.filter((x) => x !== pos), ...Array.from({ length: v }, () => pos)]
    const { errors: _e, ...rest } = pa; void _e
    onChange(errors.length ? { ...rest, errors } : rest)
  }
  return (
    <Section title="對方守備失誤" aside={<span className="text-[11px] text-muted">例如捕手漏接界外飛球 → 點 C；打擊結果「失誤」那次不用再點{pa.result === '失誤' ? '，用上面的「這次失誤算給」選人' : ''}</span>}>
      {pa.result === '失誤' && <ErrorFielderPicker loc={pa.loc} onPick={(loc) => onChange({ ...pa, loc })} ours={false} />}
      <div className="flex flex-wrap gap-1.5">
        {[...FIELD_POSITIONS, UNKNOWN_FIELDER].map((pos) => <CountButton key={pos} label={pos === UNKNOWN_FIELDER ? '不知道' : posNum(pos)} value={list.filter((x) => x === pos).length} onChange={(v) => set(pos, v)} />)}
      </div>
      {doubled && <p role="alert" className="text-[12px] text-warning-text">對方 {doubled} 算了 2 次：打擊結果「失誤」一次，這裡又記了一次。同一次失誤的話，把這裡的 {doubled} 按 − 減掉；真的是他失誤兩次就不用改。</p>}
    </Section>
  )
}

/** 趁傳進壘／失誤進壘 on the batted ball, shown once he ends further than the result alone takes him. */
function ThrowChip({ tl, who, name }: { tl: TimelineProps; who: number | 'batter'; name: string }) {
  const t = tl.throwOf(who)
  if (!t.can) return null
  return <AdvChoice kind={t.kind} onPick={(k) => tl.onThrow(who, k)} name={name} erring={tl.earned ? 'us' : 'them'} />
}

/** 對方代跑 typed in 修改資料: a name or jersey number (optional), datalist of the opponent names in this game. */
function OppRunnerField({ label, value, onChange, names, className }: { label: string; value: string; onChange: (v: string) => void; names: string[]; className?: string }) {
  const id = `opp-runner-${useId()}`
  return (
    <label className={cx('flex items-center gap-2 text-[12px] text-ink-2', className)}><span className="shrink-0 whitespace-nowrap">代跑</span>
      {/* Input is w-full: the wrapper sets its width */}
      <span className="w-[180px] max-w-full min-w-0"><Input aria-label={label} size="sm" value={value} maxLength={40} list={id} onChange={(e) => onChange(e.target.value)} placeholder="姓名或背號（沒有就空著）" /></span>
      <datalist id={id}>{names.map((n) => <option key={n} value={n} />)}</datalist>
    </label>
  )
}

/** 壘上跑者 for one plate appearance: who was on base, where each of them (and the batter) ended up, and what happened. */
function TimelineRunners({ side, pa, tl, picked }: { side: PaSide; pa: AnyPA; tl: TimelineProps; picked: number | null }) {
  const { step, nameOf } = tl
  const batterName = side === 'bat' ? (pa as BattingPA).batter || '打者' : (tl.batterOf ?? nameOf)(step.index)
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {midOf(step).map((o) => {
          const name = nameOf(o.row)
          return (
            <li key={o.row} id={`tl-runner-${o.row}`} className={cx('rounded-[var(--radius-sm)] border bg-surface px-3 py-2 flex flex-col gap-2 scroll-mt-28 transition-colors motion-reduce:transition-none', picked === o.row ? 'border-ink ring-2 ring-ink/15' : 'border-border')}>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13px] font-medium text-ink min-w-[7rem]"><span className="text-muted tnum mr-1">{o.base}B</span>{name}</span>
                <EndPicker value={tl.step.dest[o.row] ?? o.base} from={o.base} onPick={(e) => tl.onEnd(o.row, e)} label={name}
                  mistake={tl.runningOut ? { on: tl.runningOut.of(o.row), set: (on) => tl.runningOut!.set(o.row, on) } : undefined} />
                <ThrowChip tl={tl} who={o.row} name={name} />
                {tl.earned && tl.step.dest[o.row] === 'home' && <EarnedChip on={tl.earned.of(o.row)} onToggle={() => tl.earned!.toggle(o.row)} />}
                {tl.outAt?.runner(o.row).can && <OutAtChips value={tl.outAt.runner(o.row).at} onPick={(at) => tl.outAt!.setRunner(o.row, at)} name={name} />}
              </div>
              {tl.step.dest[o.row] === 'home' && <EarnedNote tl={tl} row={o.row} />}
              {tl.onPinchRunner && (tl.pinchText
                ? <div className="flex items-center gap-x-3 gap-y-2 flex-wrap">
                  <OppRunnerField label={`${name} 的代跑`} value={tl.runnerOf?.(o.row) ?? ''} onChange={(v) => tl.onPinchRunner!(o.row, v)} names={tl.pinchNames ?? []} />
                  {/* when he came in, for the 文字轉播 (紀錄比賽 notes it itself) */}
                  {tl.prAt && tl.runnerOf?.(o.row) && <label className="flex items-center gap-2 text-[12px] text-ink-2"><span className="shrink-0">換上時機</span>
                    <Select aria-label={`${tl.runnerOf(o.row)} 換上時機`} size="sm" value={tl.prAt.of(o.row) === undefined ? '' : String(tl.prAt.of(o.row))} onChange={(e) => tl.prAt!.set(o.row, e.target.value === '' ? undefined : Number(e.target.value))}
                      options={[{ value: '', label: '沒填' }, { value: '0', label: '這位打者上場前' }, ...pa.pitches.map((_, n) => ({ value: String(n + 1), label: `第 ${n + 1} 球後` }))]} />
                  </label>}
                </div>
                : <label className="flex items-center gap-2 text-[12px] text-ink-2">代跑<PlayerSelect aria-label={`${name} 的代跑`} size="sm" value={tl.runnerOf?.(o.row) ?? ''} onChange={(v) => tl.onPinchRunner!(o.row, v)} names={tl.pinchNames ?? []} placeholder="沒有代跑" className="w-[150px]" /></label>)}
            </li>
          )
        })}
        {/* the batter: where his result put him; what he does next is recorded on the following plate appearances */}
        <li className="rounded-[var(--radius-sm)] border border-ink/25 bg-surface px-3 py-2 flex flex-col gap-2 text-[13px]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-ink min-w-[7rem]"><span className="text-muted mr-1">打者</span>{batterName}<span className="text-muted font-normal ml-1">{pa.result ? `（${pa.result}）` : ''}</span></span>
            {/* where the batter ended on his own play: a single that took second on the throw ends on 2B */}
            <EndPicker value={step.batter} from={typeof batterEndFor(pa.result) === 'number' ? (batterEndFor(pa.result) as number) : 1} onPick={(e) => tl.onEnd('batter', e)} label={batterName} batter />
            <ThrowChip tl={tl} who="batter" name={batterName} />
            {tl.earned && step.batter === 'home' && <EarnedChip on={tl.earned.of(step.index)} onToggle={() => tl.earned!.toggle(step.index)} />}
            {typeof step.batter === 'number' && (
              <button type="button" onClick={() => tl.onThrowUp('batter')} className="h-9 pointer-fine:h-8 px-2.5 rounded-full border border-border bg-surface text-[12px] font-medium text-ink-2 hover:text-ink hover:bg-surface-2 cursor-pointer">
                趁傳上 {step.batter >= 3 ? '本壘' : `${step.batter + 1}B`}
              </button>
            )}
          </div>
          {step.batter === 'home' && <EarnedNote tl={tl} row={step.index} />}
          {step.batter === 'out' && tl.outAt?.batter.can && <OutAtChips value={tl.outAt.batter.at} onPick={tl.outAt.setBatter} name={batterName} />}
          {step.batter === 'out' && tl.batterMistake?.can && (
            // he reached, then was put out on this same play (a triple, then tagged out at home): an out on the bases
            <div className="flex items-center gap-2 flex-wrap">
              <button type="button" aria-pressed={tl.batterMistake.on} onClick={() => tl.batterMistake!.set(!tl.batterMistake!.on)} title="自己跑壘失誤出局（衝過頭、離壘被觸殺），算他的跑壘失誤"
                className={cx(chipBtn(tl.batterMistake.on), 'h-9 pointer-fine:h-8 px-2.5 text-[12px]')}>自己跑壘失誤</button>
              <span className="text-[11px] text-muted">上壘後在壘上被觸殺：記成壘上出局，安打照算</span>
            </div>
          )}
          {step.batter !== 'out' && step.batter !== 'home' && <span className="text-[11px] text-muted">他打完停在哪一壘；之後的盜壘、暴投等在下一個打席記</span>}
        </li>
      </ul>
      {tl.notice && <p role="alert" className="text-[12px] text-critical-text">{tl.notice}</p>}
    </div>
  )
}

export interface PaPanelProps {
  side: PaSide
  pa: AnyPA
  index: number
  total: number
  issues: string[]
  names: string[]
  pitcherNames: string[]
  onChange: (pa: AnyPA) => void
  onNav: (index: number) => void
  /** the next plate appearance (after this one, then from the top) whose batted ball lacks its 落點／軌跡 */
  nextMissing?: number
  onClose: () => void
  onDelete: () => void
  /** what deleting it changes (runs of the inning, its 打點), for the confirmation */
  deleteNote?: () => string
  /** `inning`: the inning of the row it goes next to */
  onInsert: (at: number, inning?: number) => void
  onMove: (d: -1 | 1) => void
  /** (紀錄比賽, the game still going) no 插入／移動／刪除: the batting order has to keep following */
  fixed?: boolean
  /** our half-inning: the rows before this one whose runners may still be on base, editable from here */
  others?: Array<{ index: number; pa: BattingPA }>
  onChangeOther?: (index: number, pa: BattingPA) => void
  /** the inning could be followed: runners shown as they were for this plate appearance */
  timeline?: TimelineProps
  /** the inning's saved bases do not add up: lay its runners out again from the results */
  onRebuild?: () => void
  /** (our plate appearances) change the opponent pitcher: the whole stint of this one, or from this one to its end */
  onOppPitcher?: (next: { oppPitcher?: string; oppHand?: OppHand }, mode: 'stint' | 'from') => void
  /** (our plate appearances) the first and last row of this one's opponent-pitcher stint (record/paEdit oppStintOf) */
  oppStint?: [number, number]
  /** (their plate appearances) 左打 / 右打 / 不知道 (undefined) of the opponent batter: this one, or all of his this game */
  onOppBats?: (bats: OppBats | undefined, mode: 'one' | 'slot') => void
  /** (their plate appearances) how many plate appearances that batter has this game (record/paEdit oppSlotRowsOf) */
  oppSlotCount?: number
  /** (a 突破僵局 runner) take this inning's placed runners off */
  onRemovePlaced?: () => void
  /** who stood at a position when we fielded an inning (the 登錄名單, data/gameRoster defenseTimeline): shown next to
   *  the positions in 我隊守備失誤, so an error charged to the wrong player is seen */
  fielderAt?: FielderAt
  /** (their plate appearances, 修改資料) who stood where for this one, changeable from here on (DefenseByInning `at`) */
  defense?: ReactNode
}

/**
 * 對方投手 of one of our plate appearances: one line, 修改 opens name + 左投／右投／不知道, applied once. On a plate appearance
 * that is not the first of that pitcher's stint it asks which: 整段都改 (the same man, written down wrong — the whole
 * stint, the default) or 從這個打席起換投 (a new pitcher from here to the end of that stint).
 */
function OppPitcherEdit({ pa, index, stint, onApply }: { pa: BattingPA; index: number; stint?: [number, number]; onApply: (next: { oppPitcher?: string; oppHand?: OppHand }, mode: 'stint' | 'from') => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [hand, setHand] = useState<OppHand | undefined>(undefined)
  const [mode, setMode] = useState<'stint' | 'from'>('stint')
  const start = () => { setName(pa.oppPitcher ?? ''); setHand(pa.oppHand); setMode('stint'); setOpen(true) }
  const now = [pa.oppHand ? OPP_HAND_LABEL[pa.oppHand] : '', pa.oppPitcher ?? ''].filter(Boolean).join(' ')
  if (!open) {
    return (
      <div className="flex items-center gap-2 text-[13px] text-ink-2">
        <span>對方投手：<span className={now ? 'text-ink font-medium' : 'text-muted'}>{now || '沒有記'}</span></span>
        <button type="button" onClick={start} className="ml-auto -mr-2 h-9 min-w-9 px-2 pointer-fine:h-7 pointer-fine:min-w-0 text-[12px] text-ink-2 hover:text-ink underline underline-offset-2 cursor-pointer">修改</button>
      </div>
    )
  }
  const [first, last] = stint ?? [index, index]
  const mid = first < index
  const choice: Array<{ v: OppHand | undefined; l: string }> = [{ v: 'L', l: '左投' }, { v: 'R', l: '右投' }, { v: undefined, l: '不知道' }]
  const modes: Array<{ v: 'stint' | 'from'; l: string }> = [{ v: 'stint', l: '整段都改' }, { v: 'from', l: '從這個打席起換投' }]
  const n = mode === 'stint' ? last - first + 1 : last - index + 1
  return (
    <Section title="對方投手">
      {mid && (
        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="整段都改或換投">
          {modes.map((m) => <button key={m.v} type="button" aria-pressed={mode === m.v} onClick={() => setMode(m.v)} className={chipBtn(mode === m.v)}>{m.l}</button>)}
        </div>
      )}
      <div className="flex items-end gap-2 flex-wrap">
        <label className="flex flex-col gap-1 text-[12px] text-ink-2 w-[160px]">姓名（可不填）<Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="例如 12號" /></label>
        <div className="flex items-center gap-1.5" role="group" aria-label="左投或右投">
          {choice.map((c) => <button key={c.l} type="button" aria-pressed={hand === c.v} onClick={() => setHand(c.v)} className={chipBtn(hand === c.v)}>{c.l}</button>)}
        </div>
      </div>
      <p className="text-[12px] text-muted">
        {!mid ? '會一起改到後面同一位投手的打席（到下一次換投為止）'
          : mode === 'stint' ? `同一位投手記錯了：他這一段的 ${n} 個打席一起改`
          : `對方在這個打席換投：從這裡到下一次換投前的 ${n} 個打席改成新投手，前面的不變`}
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => { onApply({ oppPitcher: name.trim() || undefined, oppHand: hand }, mid ? mode : 'from'); setOpen(false) }}>套用</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>取消</Button>
      </div>
    </Section>
  )
}

/**
 * 對方打者左右打 of one of their plate appearances: one line, 修改 opens 左打／右打／不知道, applied once. When he batted
 * more than once this game it asks which: 整段（同一棒這場）都改 (the default) or 只改這個打席 (a switch hitter).
 */
function OppBatsEdit({ pa, count, onApply }: { pa: PitchingPA; count: number; onApply: (bats: OppBats | undefined, mode: 'one' | 'slot') => void }) {
  const [open, setOpen] = useState(false)
  const [bats, setBats] = useState<OppBats | undefined>(undefined)
  const [mode, setMode] = useState<'one' | 'slot'>('slot')
  const start = () => { setBats(pa.oppBats); setMode('slot'); setOpen(true) }
  if (!open) {
    return (
      <div className="flex items-center gap-2 text-[13px] text-ink-2">
        <span>對方打者：<span className={pa.oppBats ? 'text-ink font-medium' : 'text-muted'}>{pa.oppBats ? OPP_BATS_LABEL[pa.oppBats] : '左右打沒有記'}</span></span>
        <button type="button" onClick={start} aria-label="修改對方打者左右打" className="ml-auto -mr-2 h-9 min-w-9 px-2 pointer-fine:h-7 pointer-fine:min-w-0 text-[12px] text-ink-2 hover:text-ink underline underline-offset-2 cursor-pointer">修改</button>
      </div>
    )
  }
  const choice: Array<{ v: OppBats | undefined; l: string }> = [{ v: 'L', l: '左打' }, { v: 'R', l: '右打' }, { v: undefined, l: '不知道' }]
  const modes: Array<{ v: 'one' | 'slot'; l: string }> = [{ v: 'slot', l: '整段（同一棒這場）都改' }, { v: 'one', l: '只改這個打席' }]
  const many = count > 1
  return (
    <Section title="左右打">
      {many && (
        <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="整段都改或只改這個打席">
          {modes.map((m) => <button key={m.v} type="button" aria-pressed={mode === m.v} onClick={() => setMode(m.v)} className={chipBtn(mode === m.v)}>{m.l}</button>)}
        </div>
      )}
      <div className="flex items-center gap-1.5" role="group" aria-label="左打或右打">
        {choice.map((c) => <button key={c.l} type="button" aria-pressed={bats === c.v} onClick={() => setBats(c.v)} className={chipBtn(bats === c.v)}>{c.l}</button>)}
      </div>
      <p className="text-[12px] text-muted">{many && mode === 'slot' ? `他這場的 ${count} 個打席一起改（同一棒、同一個人）` : '只改這個打席（左右開弓的打者這次站哪邊）'}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => { onApply(bats, many ? mode : 'one'); setOpen(false) }}>套用</Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>取消</Button>
      </div>
    </Section>
  )
}

/** One plate appearance — or, for a 突破僵局 runner (not a plate appearance), the runner's own small panel. */
export function PaPanel(props: PaPanelProps) {
  return isPlaced(props.pa) ? <PlacedPanel {...props} /> : isUnfinished(props.pa) ? <UnfinishedPanel {...props} /> : isNoBatter(props.pa) ? <ReliefPanel {...props} /> : <PlayPanel {...props} />
}

/** The pitches of a plate appearance cut short (未完成打席: the half ended on the bases between pitches): no ball in play. */
const UNFINISHED_PITCHES: Array<[string, string]> = [['B', '壞球'], ['CS', '好球・未揮'], ['SS', '揮空'], ['F', '界外'], ['T', '擦棒']]

/**
 * 未完成打席 (the half ended on a 盜壘失敗／牽制 between this batter's pitches): not a plate appearance, but its pitches are
 * the pitcher's. Who was up, every pitch (insert, change, delete, add), their 球速 and the 備註 can be fixed here; the
 * runner's out stays on the runner's own row (his 盜壘失敗／牽制 and out code), fixed there.
 */
function UnfinishedPanel({ side, pa, index, total, issues, names, pitcherNames, onChange, onNav, onClose, onDelete, fixed }: PaPanelProps) {
  const set = (patch: Partial<AnyPA>) => onChange({ ...pa, ...patch } as AnyPA)
  const bat = side === 'bat' ? (pa as BattingPA) : null
  const pit = side === 'pit' ? (pa as PitchingPA) : null
  const spd = (next: Array<number | null> | undefined) => ({ speeds: next && next.some((v) => v !== null) ? next : undefined })
  const [sel, setSel] = useState<{ i: number; mode?: 'insert' | 'change' } | null>(null)
  useEffect(() => setSel(null), [index])
  const remove = (i: number) => set({ pitches: pa.pitches.filter((_, k) => k !== i), ...(pa.speeds ? spd(pa.speeds.filter((_, k) => k !== i)) : {}) })
  const insert = (i: number, code: string) => set({ pitches: [...pa.pitches.slice(0, i), code, ...pa.pitches.slice(i)], ...(pa.speeds ? spd([...pa.speeds.slice(0, i), null, ...pa.speeds.slice(i)]) : {}) })
  const change = (i: number, code: string) => set({ pitches: pa.pitches.map((p, k) => (k === i ? code : p)) })
  const add = (code: string) => set({ pitches: [...pa.pitches, code], ...(pa.speeds ? { speeds: [...pa.speeds.slice(0, pa.pitches.length), null] } : {}) })
  const c = count(pa.pitches)
  // four balls or three strikes would have ended it: the result belongs on a plate appearance then
  const over = impliedResult(pa.pitches)
  const nameList = (list: string[], v: string) => (v && !list.includes(v) ? [v, ...list] : list)
  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-sm)] border border-ink/20 bg-surface-2/40 p-3 md:p-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" variant="ghost" icon={<List />} onClick={onClose}>回到清單</Button>
        <div className="flex-1 min-w-0 text-center text-[13px] text-ink tnum whitespace-nowrap">{index + 1} / {total}</div>
        <Button size="sm" variant="outline" icon={<ChevronLeft />} onClick={() => onNav(index - 1)} disabled={index === 0}>上一個</Button>
        <Button size="sm" variant="outline" onClick={() => onNav(index + 1)} disabled={index >= total - 1}>下一個<ChevronRight className="size-4" /></Button>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-[15px] font-semibold text-ink">未完成打席（不算打席）</h3>
        <p className="text-[12px] text-muted">第 {pa.inning} 局 {pa.outsBefore ?? 0} 出局，這個打席還沒打完，半局就因為壘上跑者盜壘失敗、被牽制出局結束了：打者沒有結果，下一局由他重新打。已經投的 {pa.pitches.length} 球照樣算投手的用球數、好壞球、揮空。</p>
        <p className="text-[12px] text-muted">跑者的出局記在<strong className="font-medium text-ink-2">他自己的打席</strong>（那一列的盜壘失敗／牽制出局和出局碼）；要改跑者，請到他上壘的那一列{index > 0 ? '（按「上一個」往前找）' : ''}。</p>
      </div>
      <div className="flex items-end gap-2 flex-wrap">
        {bat && <>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[150px]">打者<PlayerSelect aria-label="打者" value={bat.batter} onChange={(v) => set({ batter: v })} names={nameList(names, bat.batter)} className="w-full" placeholder="選打者" /></label>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2">棒次<Select value={bat.order ? String(bat.order) : ''} onChange={(e) => set({ order: e.target.value ? Number(e.target.value) : undefined })} options={ORDER_OPTS} className="w-[104px]" /></label>
        </>}
        {pit && <>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[150px]">投手<PlayerSelect aria-label="投手" value={pit.pitcher} onChange={(v) => set({ pitcher: v })} names={nameList(pitcherNames, pit.pitcher)} className="w-full" placeholder="選投手" /></label>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2">對方棒次<Select value={pit.oppOrder ? String(pit.oppOrder) : ''} onChange={(e) => set({ oppOrder: e.target.value ? Number(e.target.value) : undefined })} options={ORDER_OPTS} className="w-[104px]" /></label>
        </>}
      </div>
      <Section title="逐球" aside={<span className="text-[12px] text-muted tnum">{c.balls} 壞 {c.strikes} 好・點一顆球可插入、改或刪</span>}>
        <div className="flex items-center gap-2 min-h-8 flex-wrap">
          <PitchChips pitches={pa.pitches} speeds={pa.speeds} onRemove={(i) => setSel({ i })} verb="修改" picked={sel?.i} />
          {pa.pitches.length > 0 && <button type="button" onClick={() => set({ pitches: [], speeds: undefined })} className="ml-auto h-9 pointer-fine:h-7 text-[12px] text-ink-2 hover:text-ink cursor-pointer underline underline-offset-2">全部清除</button>}
        </div>
        {sel && sel.i < pa.pitches.length && (
          <div role="group" aria-label={`第 ${sel.i + 1} 球`} className="flex items-center gap-1.5 flex-wrap rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1.5">
            <span className="text-[12px] text-ink-2 tnum mr-1">第 {sel.i + 1} 球：</span>
            {!sel.mode ? (
              <>
                <Button size="sm" variant="outline" onClick={() => setSel({ ...sel, mode: 'insert' })}>在前面插入一球</Button>
                <Button size="sm" variant="outline" onClick={() => setSel({ ...sel, mode: 'change' })}>改成…</Button>
                <Button size="sm" variant="ghost" className="text-critical-text hover:text-critical-text" onClick={() => { remove(sel.i); setSel(null) }}>刪除這一球</Button>
              </>
            ) : UNFINISHED_PITCHES.map(([code, label]) => (
              <Button key={code} size="sm" variant="outline" onClick={() => { if (sel.mode === 'insert') insert(sel.i, code); else change(sel.i, code); setSel(null) }}>{label}</Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setSel(null)}>取消</Button>
          </div>
        )}
        <div role="group" aria-label="加一球" className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[12px] text-ink-2 mr-1">加一球：</span>
          {UNFINISHED_PITCHES.map(([code, label]) => <Button key={code} size="sm" variant="outline" onClick={() => add(code)}>{label}</Button>)}
        </div>
        <SpeedsField key={`${index}-${pa.pitches.length}`} pitches={pa.pitches.length} speeds={pa.speeds} onChange={(speeds) => set({ speeds })} />
        {over && <p role="alert" className="text-[12px] text-warning-text">已經 {over === '保送' ? '4 壞球' : '3 好球'}了，打席應該已經結束：請確認逐球，或把這一列刪掉、改記在一般打席。</p>}
        {pit && !!pit.priorPitchers?.length && <p className="text-[12px] text-muted">其中前 {pit.priorPitchers.reduce((a, p) => a + p.pitches, 0)} 球是換下的投手投的（{pit.priorPitchers.map((p) => `${p.name} ${p.pitches} 球`).join('、')}），算他的。</p>}
      </Section>
      <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">備註<Input value={pa.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} /></label>
      {issues.length > 0 && (
        <div role="status" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2 text-[12px] text-ink flex flex-col gap-1">
          {issues.map((m) => <div key={m} className="flex items-start gap-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-warning-text" />{m}</div>)}
        </div>
      )}
      <div className="flex pt-2 border-t border-border">
        {!fixed && <Button size="sm" variant="ghost" icon={<Trash2 />} className="ml-auto text-critical-text hover:text-critical-text" onClick={onDelete}>刪除這一列</Button>}
      </div>
    </div>
  )
}

/** A reliever who came in and made an out on the bases before he faced anyone (types.RELIEF): not a plate appearance. */
function ReliefPanel({ pa, index, total, issues, pitcherNames, onChange, onNav, onClose, onDelete, fixed }: PaPanelProps) {
  const pit = pa as PitchingPA
  const set = (patch: Partial<PitchingPA>) => onChange({ ...pit, ...patch })
  const outsOpts = [0, 1, 2].map((n) => ({ value: String(n), label: `${n} 出局時換投` }))
  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-sm)] border border-ink/20 bg-surface-2/40 p-3 md:p-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" variant="ghost" icon={<List />} onClick={onClose}>回到清單</Button>
        <div className="flex-1 min-w-0 text-center text-[13px] text-ink tnum whitespace-nowrap">{index + 1} / {total}</div>
        <Button size="sm" variant="outline" icon={<ChevronLeft />} onClick={() => onNav(index - 1)} disabled={index === 0}>上一個</Button>
        <Button size="sm" variant="outline" onClick={() => onNav(index + 1)} disabled={index >= total - 1}>下一個<ChevronRight className="size-4" /></Button>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-[15px] font-semibold text-ink">換投後未面對打者（不算打席）</h3>
        <p className="text-[12px] text-muted">這位投手上場後、還沒面對任何打者，就讓壘上跑者出局（牽制、盜壘阻殺…）。這個出局和他的牽制次數算他的，不算前一位投手；跑者自己的出局碼仍記在原本那個打席。要排在這局最後一個打席之後。</p>
      </div>
      <div className="flex items-end gap-2 flex-wrap">
        <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[150px]">投手<PlayerSelect aria-label="投手" value={pit.pitcher} onChange={(v) => set({ pitcher: v })} names={pit.pitcher && !pitcherNames.includes(pit.pitcher) ? [pit.pitcher, ...pitcherNames] : pitcherNames} className="w-full" placeholder="選投手" /></label>
        <label className="flex flex-col gap-1 text-[12px] text-ink-2">換投時<Select value={String(pit.outsBefore ?? 0)} onChange={(e) => set({ outsBefore: Number(e.target.value) })} options={outsOpts} className="w-[140px]" /></label>
      </div>
      <div className="flex items-center gap-4 flex-wrap">
        <Stepper label="牽制出局" value={pit.pk} onChange={(v) => set({ pk: v })} />
        <Stepper label="阻殺" value={pit.cs} onChange={(v) => set({ cs: v })} />
      </div>
      <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">備註<Input value={pit.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} /></label>
      {issues.length > 0 && (
        <div role="status" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2 text-[12px] text-ink flex flex-col gap-1">
          {issues.map((m) => <div key={m} className="flex items-start gap-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-warning-text" />{m}</div>)}
        </div>
      )}
      <div className="flex pt-2 border-t border-border">
        {!fixed && <Button size="sm" variant="ghost" icon={<Trash2 />} className="ml-auto text-critical-text hover:text-critical-text" onClick={onDelete}>刪除這一列</Button>}
      </div>
    </div>
  )
}

/** A runner the tie-break rule put on base: who he was, his run (opponent: earned or not), 備註, and taking them off. */
function PlacedPanel({ side, pa, index, total, issues, names, pitcherNames, onChange, onNav, onClose, timeline, onRemovePlaced }: PaPanelProps) {
  const set = (patch: Partial<AnyPA>) => onChange({ ...pa, ...patch } as AnyPA)
  const bat = isBat(side, pa) ? pa : null
  const pit = !bat ? (pa as PitchingPA) : null
  const base = timeline && typeof timeline.step.batter === 'number' ? BASE_ZH[timeline.step.batter] : ''
  const run = pa.code === 'R' || pa.code === 'ER'
  const orderOpts = ORDER_OPTS
  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-sm)] border border-ink/20 bg-surface-2/40 p-3 md:p-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" variant="ghost" icon={<List />} onClick={onClose}>回到清單</Button>
        <div className="flex-1 min-w-0 text-center text-[13px] text-ink tnum whitespace-nowrap">{index + 1} / {total}</div>
        <Button size="sm" variant="outline" icon={<ChevronLeft />} onClick={() => onNav(index - 1)} disabled={index === 0}>上一個</Button>
        <Button size="sm" variant="outline" onClick={() => onNav(index + 1)} disabled={index >= total - 1}>下一個<ChevronRight className="size-4" /></Button>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-[15px] font-semibold text-ink">突破僵局跑者（不算打席）</h3>
        <p className="text-[12px] text-muted">延長賽開始時照規則放上{base || '壘'}；他之後的盜壘、得分、出局，在後面打席的壘包圖上改。</p>
      </div>
      {bat ? (
        <div className="flex items-end gap-2 flex-wrap">
          <label className="flex flex-col gap-1 text-[12px] text-ink-2">棒次<Select value={bat.order ? String(bat.order) : ''} onChange={(e) => set({ order: e.target.value ? Number(e.target.value) : undefined })} options={orderOpts} className="w-[104px]" /></label>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[150px]">打者<PlayerSelect aria-label="突破僵局跑者" value={bat.batter} onChange={(v) => set({ batter: v })} names={bat.batter && !names.includes(bat.batter) ? [bat.batter, ...names] : names} className="w-full" /></label>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[150px]">代跑<PlayerSelect aria-label="代跑" value={bat.runner ?? ''} onChange={(v) => { const n = { ...bat, runner: v || undefined }; if (!v) delete n.runner; onChange(n) }} names={names.filter((n) => n !== bat.batter)} placeholder="沒有代跑" className="w-full" /></label>
        </div>
      ) : pit && (
        <div className="flex items-end gap-2 flex-wrap">
          <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[150px]">投手<PlayerSelect aria-label="投手" value={pit.pitcher} onChange={(v) => set({ pitcher: v })} names={pit.pitcher && !pitcherNames.includes(pit.pitcher) ? [pit.pitcher, ...pitcherNames] : pitcherNames} className="w-full" /></label>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2">對方棒次<Select value={pit.oppOrder ? String(pit.oppOrder) : ''} onChange={(e) => set({ oppOrder: e.target.value ? Number(e.target.value) : undefined })} options={orderOpts} className="w-[104px]" /></label>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2 w-[140px]">對方打者<Input value={pit.oppBatter ?? ''} onChange={(e) => set({ oppBatter: e.target.value || undefined })} placeholder="可不填" /></label>
          <label className="flex flex-col gap-1 text-[12px] text-ink-2 w-[160px]">代跑<Input aria-label="對方代跑" value={pit.runner ?? ''} maxLength={40} onChange={(e) => { const n = { ...pit, runner: e.target.value || undefined }; if (!e.target.value) delete n.runner; onChange(n) }} placeholder="沒有代跑就空著" /></label>
        </div>
      )}
      <div className="flex items-center gap-2 flex-wrap text-[13px] text-ink-2">
        <span>結果：{pa.code ? CODE_LABEL[pa.code] ?? pa.code : '—'}</span>
        {pit && run && timeline?.earned && <EarnedChip on={timeline.earned.of(index)} onToggle={() => timeline.earned!.toggle(index)} />}
      </div>
      {pit && run && timeline && <EarnedNote tl={timeline} row={index} />}
      <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">備註<Input value={pa.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} /></label>
      {issues.length > 0 && (
        <div role="status" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2 text-[12px] text-ink flex flex-col gap-1">
          {issues.map((m) => <div key={m} className="flex items-start gap-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-warning-text" />{m}</div>)}
        </div>
      )}
      {onRemovePlaced && (
        <div className="flex pt-2 border-t border-border">
          <Button size="sm" variant="ghost" icon={<Trash2 />} className="ml-auto text-critical-text hover:text-critical-text" onClick={onRemovePlaced}>刪除這局的突破僵局跑者</Button>
        </div>
      )}
    </div>
  )
}

// the pitches 修改資料 inserts or changes to (the result's own last pitch — 擊進場內, 觸身 — comes from the result)
const PITCH_EDIT: Array<[string, string]> = [['B', '壞球'], ['CS', '好球・未揮'], ['SS', '揮空'], ['F', '界外'], ['T', '擦棒']]
function PlayPanel({ side, pa, index, total, issues, names, pitcherNames, onChange, onNav, onClose, onDelete, deleteNote, onInsert, onMove, fixed, others = [], onChangeOther, timeline, onRebuild, onOppPitcher, oppStint, onOppBats, oppSlotCount = 1, fielderAt, nextMissing, defense }: PaPanelProps) {
  const whoAt = side === 'pit' ? (pos: string) => (pos === 'P' ? (pa as PitchingPA).pitcher || undefined : fielderAt?.(pa.inning, pos, index)) : undefined
  const set = (patch: Partial<AnyPA>) => onChange({ ...pa, ...patch } as AnyPA)
  // a play after a later pitch now follows the one before it
  // (球速 follow their pitch: an inserted pitch has none, a removed one takes its speed with it)
  const spd = (next: Array<number | null> | undefined) => ({ speeds: next && next.some((v) => v !== null) ? next : undefined })
  const removePitch = (i: number) => set({ pitches: pa.pitches.filter((_, k) => k !== i), ...(pa.events ? { events: pa.events.map((e) => (e.at > i ? { ...e, at: e.at - 1 } : e)) } : {}), ...(pa.speeds ? spd(pa.speeds.filter((_, k) => k !== i)) : {}) })
  // one pitch picked to change: 在前面插入 (a pitch missed — the plays before it stay before it), 改成, 刪除
  const [pitchSel, setPitchSel] = useState<{ i: number; mode?: 'insert' | 'change' } | null>(null)
  useEffect(() => setPitchSel(null), [index])
  // 先點擊球 (like 紀錄比賽): a ball in play with no result yet — or one the site worked out — shows the ball first
  // (what was picked before the result could be worked out: the calls and where the batter ended)
  const [flags, setFlags] = useState<Pick<BallFacts, 'error' | 'foul' | 'groundRule' | 'batter'>>({})
  useEffect(() => setFlags({}), [index])
  const ballFirst = pa.pitches[pa.pitches.length - 1] === 'IP' && (!pa.result || !!timeline?.auto)
  // a half whose runners do not add up has no timeline (often right after a plate appearance was inserted): the result
  // is then worked out from this row alone — the outs and bases it says — and nothing follows the runners
  const [plain, setPlain] = useState<{ why?: string; ask?: string }>({})
  useEffect(() => setPlain({}), [index])
  const onBallPlain = (f: BallFacts) => {
    const ball = { loc: f.loc, traj: f.traj as AnyPA['traj'], quality: f.quality as AnyPA['quality'] }
    const got = f.batter === undefined ? null : inferResult({ outs: pa.outsBefore ?? 0, runners: [...String(pa.basesBefore ?? '')].filter((c) => '123'.includes(c)).map((c) => ({ row: -Number(c), base: Number(c) })) }, f)
    if (got && 'result' in got) { setPlain({ why: got.why }); onChange(withResult({ ...pa, ...ball } as AnyPA, got.result)); return }
    setPlain(got ? { ask: got.ask } : {})
    set(ball)
  }
  const autoWhy = timeline ? timeline.auto?.why : plain.why
  const ballAsk = timeline ? timeline.ballAsk : plain.ask
  const facts: BallFacts = { loc: pa.loc, traj: pa.traj, quality: pa.quality, ...(timeline?.auto ? { ...timeline.auto.flags, batter: timeline.step.batter } : flags) }
  const insertPitch = (i: number, code: string) => set({ pitches: [...pa.pitches.slice(0, i), code, ...pa.pitches.slice(i)], ...(pa.events ? { events: pa.events.map((e) => (e.at >= i ? { ...e, at: e.at + 1 } : e)) } : {}), ...(pa.speeds ? spd([...pa.speeds.slice(0, i), null, ...pa.speeds.slice(i)]) : {}) })
  const changePitch = (i: number, code: string) => set({ pitches: pa.pitches.map((p, k) => (k === i ? code : p)) })
  const c = count(pa.pitches)
  const bases = new Set((pa.basesBefore ?? '').split(''))
  const codes = side === 'bat' ? ['I', 'II', 'III', 'L', 'R'] : ['I', 'II', 'III', 'L', 'R', 'ER']
  const bat = isBat(side, pa) ? pa : null
  const pit = !bat ? (pa as PitchingPA) : null
  const [picked, setPicked] = useState<number | null>(null)
  const [whoOpen, setWhoOpen] = useState(false)
  useEffect(() => { setPicked(null); setWhoOpen(false) }, [index])
  // opening a plate appearance (or moving to the next) brings it into view
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (ref.current) scrollBelowHeader(ref.current) }, [index])
  return (
    <div ref={ref} className="flex flex-col gap-4 rounded-[var(--radius-sm)] border border-ink/20 bg-surface-2/40 p-3 md:p-4">
      {/* where am I */}
      <div className="flex items-center gap-2 flex-wrap">
        <Button size="sm" variant="ghost" icon={<List />} onClick={onClose}>回到清單</Button>
        <div className="flex-1 min-w-0 text-center text-[13px] text-ink tnum whitespace-nowrap" aria-label={`第 ${index + 1} / ${total} 個打席`}><span className="hidden sm:inline">第 </span>{index + 1} / {total}<span className="hidden sm:inline"> 個打席</span></div>
        <Button size="sm" variant="outline" icon={<ChevronLeft />} onClick={() => onNav(index - 1)} disabled={index === 0}>上一個</Button>
        <Button size="sm" variant="outline" onClick={() => onNav(index + 1)} disabled={index >= total - 1}>下一個<ChevronRight className="size-4" /></Button>
        {nextMissing !== undefined && <Button size="sm" variant="ghost" className="basis-full sm:basis-auto" onClick={() => onNav(nextMissing)}>下一個缺落點／軌跡的<ChevronRight className="size-4" /></Button>}
      </div>

      {/* situation */}
      <Section title="局面">
        <div className="flex items-center gap-x-5 gap-y-2 flex-wrap">
          {timeline ? (
            // worked out from the plate appearances before it: inning, outs and runners when he came up (change the runners below)
            <span className="text-[14px] text-ink tnum">
              第 {pa.inning} 局・{Math.max(0, (pa.outsBefore ?? 0) - timeline.step.moves.filter((m) => m.to === 'out').length)} 出局・
              {timeline.step.before.length ? [...timeline.step.before].sort((a, z) => a.base - z.base).map((o) => `${o.base}B ${timeline.nameOf(o.row)}`).join('、') : '壘上無人'}
            </span>
          ) : (
            <>
            <Stepper label="局" value={pa.inning} onChange={(v) => set({ inning: Math.max(1, v) })} />
            <>
              <div className="inline-flex items-center gap-1.5 text-[13px]">
                <span className="text-ink-2">出局(前)</span>
                {[0, 1, 2].map((o) => <button key={o} type="button" aria-pressed={pa.outsBefore === o} onClick={() => set({ outsBefore: o })} className={cx(chipBtn(pa.outsBefore === o), 'w-10 px-0 tnum')}>{o}</button>)}
              </div>
              <div className="inline-flex items-center gap-1.5 text-[13px]">
                <span className="text-ink-2">壘上(前)</span>
                {([1, 2, 3] as const).map((b) => <button key={b} type="button" aria-pressed={bases.has(String(b))} onClick={() => set({ basesBefore: toggleBase(pa.basesBefore, b) })} className={cx(chipBtn(bases.has(String(b))), 'w-11 px-0')}>{b}B</button>)}
                <span className="text-[12px] text-muted tnum ml-1">{pa.basesBefore || '—'}</span>
              </div>
            </>
            </>
          )}
        </div>
        {!timeline && onRebuild && (
          <div role="status" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2.5 text-[12px] text-ink flex flex-col gap-2">
            <span>這局記下的壘上狀況前後對不起來（剛插入或刪除了打席、舊的匯入資料，或之前的錯誤留下的），所以沒辦法顯示壘包圖。按下面的按鈕依打擊結果重建（盜壘、暴投等投球之間的跑壘會保留），再逐一修正。</span>
            <Button size="sm" variant="outline" className="self-start" onClick={onRebuild}>依打擊結果重建這局的跑者</Button>
          </div>
        )}
      </Section>

      {/* who: one line; the selects only when changing it (or when nobody is filled in yet) */}
      {!whoOpen && (bat ? bat.batter : pit?.pitcher) ? (
        <div className="flex items-center gap-2 text-[14px] text-ink">
          {bat ? <span><span className="text-muted tnum">{bat.order ? `第 ${bat.order} 棒` : '棒次—'}</span> <span className="font-semibold">{bat.batter}</span> <span className="text-muted">{bat.pos}</span></span>
            : <span>投手 <span className="font-semibold">{pit!.pitcher}</span><span className="text-muted">・對方{pit!.oppOrder ? `第 ${pit!.oppOrder} 棒` : ''}{pit!.oppBatter ? ` ${pit!.oppBatter}` : ''}{pit!.runner ? `・${pinchMark(pit!.runner)}` : ''}</span></span>}
          <button type="button" onClick={() => setWhoOpen(true)} className="ml-auto -mr-2 h-9 min-w-9 px-2 pointer-fine:h-7 pointer-fine:min-w-0 text-[12px] text-ink-2 hover:text-ink underline underline-offset-2 cursor-pointer">修改</button>
        </div>
      ) : bat ? (
        <Section title="打者">
          <div className="flex items-end gap-2 flex-wrap">
            <label className="flex flex-col gap-1 text-[12px] text-ink-2">棒次<Select value={bat.order ? String(bat.order) : ''} onChange={(e) => set({ order: e.target.value ? Number(e.target.value) : undefined })} options={ORDER_OPTS} className="w-[104px]" /></label>
            <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[160px]">打者<PlayerSelect aria-label="打者" value={bat.batter} onChange={(v) => set({ batter: v })} names={bat.batter && !names.includes(bat.batter) ? [bat.batter, ...names] : names} className="w-full" /></label>
            <label className="flex flex-col gap-1 text-[12px] text-ink-2">守位<Select value={bat.pos ?? ''} onChange={(e) => set({ pos: e.target.value || undefined })} options={[{ value: '', label: '—' }, ...POSITIONS.map((p) => ({ value: p, label: posNum(p) }))]} className="w-[88px]" /></label>
          </div>
        </Section>
      ) : pit && (
        <Section title="投手與對方打者">
          <div className="flex items-end gap-2 flex-wrap">
            <label className="flex flex-col gap-1 text-[12px] text-ink-2 flex-1 min-w-[160px]">我隊投手<PlayerSelect aria-label="投手" value={pit.pitcher} onChange={(v) => set({ pitcher: v })} names={pit.pitcher && !pitcherNames.includes(pit.pitcher) ? [pit.pitcher, ...pitcherNames] : pitcherNames} className="w-full" /></label>
            <label className="flex flex-col gap-1 text-[12px] text-ink-2">對方棒次<Select value={pit.oppOrder ? String(pit.oppOrder) : ''} onChange={(e) => set({ oppOrder: e.target.value ? Number(e.target.value) : undefined })} options={ORDER_OPTS} className="w-[104px]" /></label>
            <label className="flex flex-col gap-1 text-[12px] text-ink-2 w-[140px]">對方打者<Input value={pit.oppBatter ?? ''} onChange={(e) => set({ oppBatter: e.target.value || undefined })} placeholder="可不填" /></label>
            <label className="flex flex-col gap-1 text-[12px] text-ink-2 w-[160px]">代跑<Input aria-label="對方代跑" value={pit.runner ?? ''} maxLength={40} onChange={(e) => { const n = { ...pit, runner: e.target.value || undefined }; if (!e.target.value) delete n.runner; onChange(n) }} placeholder="他上壘後換人才填" /></label>
          </div>
        </Section>
      )}

      {bat && onOppPitcher && <OppPitcherEdit key={index} pa={bat} index={index} stint={oppStint} onApply={onOppPitcher} />}
      {pit && onOppBats && <OppBatsEdit key={index} pa={pit} count={oppSlotCount} onApply={onOppBats} />}

      {/* pitches */}
      <Section title="逐球" aside={<span className="text-[12px] text-muted tnum">{c.balls} 壞 {c.strikes} 好・點一顆球可插入、改或刪；點跑壘事件可刪除</span>}>
        <div className="flex items-center gap-2 min-h-8 flex-wrap">
          {timeline
            ? <PitchPlays pitches={pa.pitches} speeds={pa.speeds} events={timeline.step.moves} whoOf={(n) => timeline.nameOf(timeline.step.moves[n]?.row)} onRemovePitch={(i) => setPitchSel({ i })} verb="修改" picked={pitchSel?.i} onRemovePlay={timeline.onRemovePlay} />
            : <PitchChips pitches={pa.pitches} speeds={pa.speeds} onRemove={(i) => setPitchSel({ i })} verb="修改" picked={pitchSel?.i} />}
          {pa.pitches.length > 0 && <button type="button" onClick={() => set({ pitches: [], ...(pa.events ? { events: pa.events.map((e) => ({ ...e, at: 0 })) } : {}) })} className="ml-auto h-9 pointer-fine:h-7 text-[12px] text-ink-2 hover:text-ink cursor-pointer underline underline-offset-2">全部清除</button>}
        </div>
        {pitchSel && pitchSel.i < pa.pitches.length && (
          <div role="group" aria-label={`第 ${pitchSel.i + 1} 球`} className="flex items-center gap-1.5 flex-wrap rounded-[var(--radius-sm)] border border-border bg-surface px-2 py-1.5">
            <span className="text-[12px] text-ink-2 tnum mr-1">第 {pitchSel.i + 1} 球：</span>
            {!pitchSel.mode ? (
              <>
                <Button size="sm" variant="outline" onClick={() => setPitchSel({ ...pitchSel, mode: 'insert' })}>在前面插入一球</Button>
                <Button size="sm" variant="outline" onClick={() => setPitchSel({ ...pitchSel, mode: 'change' })}>改成…</Button>
                <Button size="sm" variant="ghost" className="text-critical-text hover:text-critical-text" onClick={() => { removePitch(pitchSel.i); setPitchSel(null) }}>刪除這一球</Button>
              </>
            ) : PITCH_EDIT.map(([code, label]) => (
              <Button key={code} size="sm" variant="outline" onClick={() => { if (pitchSel.mode === 'insert') insertPitch(pitchSel.i, code); else changePitch(pitchSel.i, code); setPitchSel(null) }}>{label}</Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setPitchSel(null)}>取消</Button>
          </div>
        )}
        {/* why the last change to the runners did not go through, right where it was tried */}
        {timeline?.notice && <p role="alert" className="text-[12px] text-critical-text">{timeline.notice}</p>}
        <SpeedsField key={`${index}-${pa.pitches.length}`} pitches={pa.pitches.length} speeds={pa.speeds} onChange={(speeds) => set({ speeds })} />
        <PitchPad onPitch={(code) => { if (pa.pitches[pa.pitches.length - 1] !== 'IP') set({ pitches: [...pa.pitches, code], ...(pa.speeds ? { speeds: [...pa.speeds.slice(0, pa.pitches.length), null] } : {}) }) }} disabled={pa.pitches[pa.pitches.length - 1] === 'IP'} twoStrikes={count(pa.pitches).strikes === 2} />
        {timeline && <PlayBuilder side={side} pitches={pa.pitches.length} tl={timeline} />}
      </Section>

      {/* result */}
      {ballFirst && (
        <Section title="擊球" aside={<span className="text-[11px] text-muted">點落點、軌跡和打者到哪，網站判斷結果</span>}>
          <BallFirst facts={facts} onChange={(f) => { setFlags({ error: f.error, foul: f.foul, groundRule: f.groundRule, batter: f.batter }); if (timeline) timeline.onBall(f); else onBallPlain(f) }} />
          {ballAsk && <p role="alert" className="text-[12px] text-critical-text">判斷不出結果：{ballAsk}</p>}
        </Section>
      )}
      <Section title="結果" aside={autoWhy && pa.result ? <span className="text-[11px] text-accent-text">自動判斷：{autoWhy}</span> : ballFirst ? <span className="text-[11px] text-muted">或直接選打擊結果</span> : undefined}>
        <ResultChips value={pa.result} onPick={(r) => { setPlain({}); if (timeline) timeline.onResult(r); else onChange(withResult(pa, r)) }} />
      </Section>
      {!ballFirst && pa.result && !NO_BATTED_BALL.has(pa.result) && (
        <BattedBallPicker result={pa.result} value={pa} onChange={(v) => set({ loc: v.loc, traj: v.traj, quality: v.quality })} required />
      )}

      {/* running and scoring: the same moves as tapping a runner while recording */}
      {timeline ? (
        <Section title="壘上跑者" aside={<span className="text-[11px] text-muted">打擊結果發生時誰在壘上（逐球跑壘之後）、打完各自到哪；改了之後後面的打席自動跟著變</span>}>
          <TimelineRunners side={side} pa={pa} tl={timeline} picked={picked} />
          {bat && <div className="mt-1"><Stepper label="打點" value={bat.rbi} onChange={(v) => set({ rbi: Math.min(4, v) })} max={4} /></div>}
          {pit && <div className="mt-1"><Stepper label="對方打點" value={pit.rbi ?? 0} onChange={(v) => { const { rbi: _r, ...rest } = pit; void _r; onChange(v ? { ...rest, rbi: Math.min(4, v) } : rest) }} max={4} /></div>}
        </Section>
      ) : null}
      {timeline && pit && !timeline.step.before.length && !timeline.step.moves.length ? (
        // with runners on, 被盜壘／阻殺／暴投／捕逸／牽制出局 are counted from the plays in 逐球; with nobody on, a wild pitch
        // or passed ball has no runner to pick, so it is counted here
        <Section title="壘上無人時的暴投・捕逸" aside={<span className="text-[11px] text-muted">壘上有人時，在上面「逐球」選跑者記，次數會自動算</span>}>
          <div className="flex flex-wrap gap-1.5">
            <CountButton label="暴投" value={pit.wp} onChange={(v) => set({ wp: v })} />
            <CountButton label="捕逸" value={pit.pb} onChange={(v) => set({ pb: v })} />
          </div>
        </Section>
      ) : null}
      {timeline ? (pit ? <OurErrors pa={pit} onChange={onChange} who={whoAt} /> : bat && <TheirErrors pa={bat} onChange={onChange} />) : bat ? (
        <>
          <Section title="打點">
            <Stepper label="打點" value={bat.rbi} onChange={(v) => set({ rbi: Math.min(4, v) })} max={4} />
          </Section>
          <TheirErrors pa={bat} onChange={onChange} />
          {others.length > 0 && onChangeOther && (
            <Section title="壘上其他跑者" aside={<span className="text-[11px] text-muted">這局在這個打席之前上壘的人；他們在這個打席期間盜壘、失誤進壘、得分，在這裡記</span>}>
              <ul className="flex flex-col gap-2">
                {others.map(({ index: k, pa: o }) => (
                  <li key={k} className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 flex-wrap text-[13px]">
                      <span className="font-medium text-ink">{o.runner || o.batter}</span>
                      {o.runner && <span className="text-[11px] text-muted">代跑（{o.batter}）</span>}
                      <span className="text-[11px] text-muted tnum">第 {k + 1} 個打席</span>
                      <RunPath pa={o} />
                    </div>
                    <RunButtons pa={o} onChange={(n) => onChangeOther(k, n)} label={o.runner || o.batter} />
                    <label className="flex items-center gap-2 text-[12px] text-ink-2">代跑<PlayerSelect aria-label={`${o.batter} 的代跑`} size="sm" value={o.runner ?? ''} onChange={(v) => { const n = { ...o, runner: v || undefined }; if (!v) delete n.runner; onChangeOther(k, n) }} names={names.filter((n) => n !== o.batter)} placeholder="沒有代跑" className="w-[150px]" /></label>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </>
      ) : pit && (
        <>
          <Section title="對方打點">
            <Stepper label="對方打點" value={pit.rbi ?? 0} onChange={(v) => { const { rbi: _r, ...rest } = pit; void _r; onChange(v ? { ...rest, rbi: Math.min(4, v) } : rest) }} max={4} />
          </Section>
          <Section title="跑壘與失分" aside={<span className="text-[11px] text-muted">這個打席期間發生的；點一下加一次</span>}>
            <div className="flex flex-wrap gap-1.5">
              <CountButton label="被盜壘" value={pit.sba} onChange={(v) => set({ sba: v })} />
              <CountButton label="阻殺（盜壘失敗）" value={pit.cs} onChange={(v) => set({ cs: v })} />
              <CountButton label="暴投" value={pit.wp} onChange={(v) => set({ wp: v })} />
              <CountButton label="捕逸" value={pit.pb} onChange={(v) => set({ pb: v })} />
              <CountButton label="牽制出局" value={pit.pk} onChange={(v) => set({ pk: v })} />
            </div>
          </Section>
          <OurErrors pa={pit} onChange={onChange} who={whoAt} />
        </>
      )}

{!timeline && (
      <Section title="結果代碼" aside={<span className="text-[11px] text-muted">I／II／III 這個打席造成第幾個出局；L 殘壘；R 得分{side === 'pit' ? '（非自責）；ER 自責分' : ''}</span>}>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!pa.code} onClick={() => { const n = { ...pa }; delete n.code; onChange(n) }} className={chipBtn(!pa.code)}>無</button>
          {codes.map((k) => <button key={k} type="button" aria-pressed={pa.code === k} onClick={() => set({ code: k })} className={chipBtn(pa.code === k)}>{k}<span className="ml-1 text-[11px] opacity-70">{CODE_LABEL[k]}</span></button>)}
        </div>
      </Section>
      )}

      {defense && <Section title="守備陣容" aside={<span className="text-[11px] text-muted">這個打席我隊誰守哪裡；在這裡換人，從這個打席起生效</span>}>{defense}</Section>}

      <label className="flex flex-col gap-1 text-[12px] font-medium text-ink-2">備註<Input value={pa.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} /></label>

      {issues.length > 0 && (
        <div role="status" className="rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] px-3 py-2 text-[12px] text-ink flex flex-col gap-1">
          {issues.map((m) => <div key={m} className="flex items-start gap-1.5"><AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-warning-text" />{m}</div>)}
          {/* 上壘卻記出局碼 (saved before 壘上跑者 counted it): one click */}
          {bat && needsOutOnBase(bat) && (
            <Button size="sm" variant="outline" className="self-start" onClick={() => {
              const events = (bat.events ?? []).some(isBatterOutMark) ? bat.events : [...(bat.events ?? []), batterOutMark(bat.result, bat.pitches.length)]
              onChange({ ...bat, outOnBase: 1, events })
            }}>設成壘上出局</Button>
          )}
        </div>
      )}

      {!fixed && <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-border">
        <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => onInsert(index, pa.inning)}>在前面插入</Button>
        <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => onInsert(index + 1, pa.inning)}>在後面插入</Button>
        <Button size="sm" variant="ghost" icon={<ArrowUp />} aria-label="往前移" title="往前移" onClick={() => onMove(-1)} disabled={index === 0} />
        <Button size="sm" variant="ghost" icon={<ArrowDown />} aria-label="往後移" title="往後移" onClick={() => onMove(1)} disabled={index >= total - 1} />
        <Button size="sm" variant="ghost" icon={<Trash2 />} className="ml-auto text-critical-text hover:text-critical-text" onClick={() => { if (window.confirm(`刪除第 ${index + 1} 個打席？${deleteNote ? `\n${deleteNote()}` : ''}\n（按「儲存修改」後才會生效）`)) onDelete() }}>刪除這個打席</Button>
      </div>}
    </div>
  )
}

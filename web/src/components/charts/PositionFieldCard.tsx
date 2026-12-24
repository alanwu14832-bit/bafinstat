import { useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Card } from '../ui/Card'
import { Fig, FigureTable, NameCell, nameWidth } from '../ui/FigureTable'
import { MoreRows } from '../ui/MoreRows'
import { Tabs } from '../ui/Tabs'
import { fillOf, inkOf, polar, wedge } from './FieldSlices'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { cx } from '../../lib/format'
import { FIELD_POS, POS_SMALL_TC, POS_WORD, type FieldPos, type PosPlayer, type PosStat } from '../../data/fieldingView'
import { ipDisplay } from '../../data/stats'
import { pointDate } from '../../data/timeScale'
import { f3 } from '../../lib/fmt'

/* The site's field (FieldSlices: 400 wide, home plate at (200, 292)) with one outfield slice a fielder, and the catcher's own ground
   behind the plate, which that drawing has no room for. */
const W = 400, H = 366, BEHIND = 5
/** (in the narrow slices the words stand where three figures and a code have the most room to every side) */
const INNER = { '3B': { x: 127, y: 183 }, SS: { x: 175.5, y: 167 }, '2B': { x: 224.5, y: 167 }, '1B': { x: 273, y: 183 } }
const SHAPE = {} as Record<FieldPos, { d: string; x: number; y: number; dy?: number }>
;(['LF', 'CF', 'RF'] as const).forEach((p, i) => { const a = -45 + i * 30, [x, y] = polar(221, a + 15); SHAPE[p] = { d: wedge(166, 276, a, a + 30), x, y } })
;(['3B', 'SS', '2B', '1B'] as const).forEach((p, i) => { const a = -45 + i * 22.5; SHAPE[p] = { d: wedge(76, 161, a, a + 22.5), ...INNER[p] } })
SHAPE.P = { d: wedge(0, 71, -45, 45), x: 200, y: 250 }
SHAPE.C = { d: wedge(0, 66, 135, 225), x: 200, y: 292 + BEHIND + 37, dy: BEHIND }
const at = (p: FieldPos) => (SHAPE[p].dy ? `translate(0 ${SHAPE[p].dy})` : undefined)

/** a list up to this long is shown whole (on a phone, where the two stand one under the other, a shorter one); of a longer one the
 *  first, and a button in the last row's place for the rest */
const WHOLE = 6, WHOLE_PHONE = 4
const ROW = 42, HEAD = 28

type Metric = 'e' | 'tc'
const METRICS: Array<{ value: Metric; label: string }> = [{ value: 'e', label: '失誤' }, { value: 'tc', label: '守備機會' }]
/** One game with an error at a position, as the list says it. */
export interface GameName { date: string; opponent: string }

/**
 * 每個守位 (2026-12-24, was 球場上的失誤): the field with what each position made of its chances, painted in our colour by its errors (or by its
 * chances), and beside it the position picked: its 守備率, who stood there and the games with an error. It opens on the position with
 * the most errors. `only`: a 守位 filter is on, and the rest of the field says nothing (nor does a position nobody has played). `uncharged`: the team's errors nobody was given. `multi`: the games are of several seasons, so a day says its year.
 */
export function PositionFieldCard({ stats, id, className, only, uncharged = 0, multi = false, onPlayer, onGame, gameOf }: {
  stats: Record<FieldPos, PosStat>; id?: string; className?: string; only?: string[]; uncharged?: number; multi?: boolean
  onPlayer?: (name: string) => void; onGame?: (gameId: string) => void; gameOf: (gameId: string) => GameName | undefined
}) {
  const [metric, setMetric] = useState<Metric>('e')
  const [picked, setPicked] = useState<FieldPos | null>(null)
  // the position reached by the keyboard: its ring is drawn over its neighbours
  const [focus, setFocus] = useState<FieldPos | null>(null)
  const [all, setAll] = useState<'' | 'who' | 'games'>('')
  const whole = useMediaQuery('(max-width: 743px)') ? WHOLE_PHONE : WHOLE
  const shownOf = (n: number, open: boolean) => (open || n <= whole ? n : whole - 1)
  /** a list's height in rows, the button's among them */
  const rowsOf = (n: number) => Math.min(n, whole)
  const wanted = (p: FieldPos) => !only?.length || only.includes(p)
  // (one nobody has stood at in these games has no more to say than one the filter leaves out)
  const on = (p: FieldPos) => wanted(p) && stats[p].players.length > 0
  const open = FIELD_POS.filter(on)
  if (!open.length) return null
  const val = (p: FieldPos) => stats[p][metric]
  const max = Math.max(0, ...open.map(val))
  // until one is picked: the position with the most (level: the one with more chances)
  const top = [...open].sort((a, b) => val(b) - val(a) || stats[b].tc - stats[a].tc)[0]
  const sel = stats[picked && on(picked) ? picked : top]
  const pick = (p: FieldPos) => { setPicked(p); setAll('') }
  // the halves keep the height of the longest position, so picking another one moves nothing under the card
  const room = (n: (p: PosStat) => number) => Math.max(0, ...open.map((p) => n(stats[p])))
  const men = room((p) => rowsOf(p.players.length)), games = room((p) => rowsOf(p.errorGames.length))
  // (on a phone the two lists stand one under the other: together as long as the longest pair)
  const left = room((p) => rowsOf(p.players.length) + rowsOf(p.errorGames.length)) - rowsOf(sel.players.length)
  const style = { '--men': `${HEAD + men * ROW}px`, '--games': `${HEAD + games * ROW}px`, '--games-2': `${HEAD + Math.ceil(games / 2) * ROW}px`, '--games-under': `${HEAD + left * ROW}px` } as CSSProperties
  const players = sel.players.slice(0, shownOf(sel.players.length, all === 'who')), errorGames = sel.errorGames.slice(0, shownOf(sel.errorGames.length, all === 'games'))
  const key = (p: FieldPos) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(p) } }
  return (
    <Card id={id} title="每個守位" className={className}
      subtitle={`守備機會是刺殺＋助殺＋失誤，守備率是其中沒有失誤的比例，不到 ${POS_SMALL_TC} 次機會寫「樣本小」${uncharged ? `。有 ${uncharged} 次失誤沒記是誰的，不在這張圖裡` : ''}`}
      corner={<Tabs aria-label="球場上的數字" value={metric} onChange={setMetric} items={METRICS} />}>
      {/* (by the card's own width: beside an open 球員快看 a laptop's card is as narrow as a tablet's) */}
      <div className="@container/pos">
        <div style={style} className="grid grid-cols-1 gap-y-5 items-start @2xl/pos:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] @2xl/pos:grid-rows-[auto_1fr] @2xl/pos:gap-x-9 @5xl/pos:grid-cols-[27rem_minmax(0,1fr)_minmax(0,1fr)] @5xl/pos:gap-x-11">
          <div className="@2xl/pos:row-span-2 w-full max-w-[27rem] mx-auto">
            <div className="@container/field relative w-full" style={{ aspectRatio: `${W}/${H}` }}>
              <svg role="group" aria-label={`各守位的${METRICS.find((m) => m.value === metric)!.label}`} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full block overflow-visible">
                {FIELD_POS.map((p) => on(p)
                  ? <path key={p} data-pos={p} d={SHAPE[p].d} transform={at(p)} fill={fillOf(val(p), max)} stroke="var(--surface)" strokeWidth="3" role="button" tabIndex={0} aria-pressed={sel.pos === p} aria-label={`${POS_WORD[p]}：失誤 ${stats[p].e}，守備機會 ${stats[p].tc}`}
                      className="cursor-pointer outline-none" onClick={() => pick(p)} onKeyDown={key(p)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setFocus(p) }} onBlur={() => setFocus((f) => (f === p ? null : f))}><title>{`${POS_WORD[p]}：失誤 ${stats[p].e}，守備機會 ${stats[p].tc}`}</title></path>
                  : <path key={p} data-pos={p} d={SHAPE[p].d} transform={at(p)} fill="var(--surface-2)" stroke="var(--surface)" strokeWidth="3"><title>{`${POS_WORD[p]}：${wanted(p) ? '還沒有人守過' : '不在篩選裡'}`}</title></path>)}
                {/* (the ring and the outline over every shape, or a neighbour would cover half of them) */}
                {focus && on(focus) && <path aria-hidden data-focus={focus} d={SHAPE[focus].d} transform={at(focus)} fill="none" stroke="color-mix(in srgb, var(--ink) 45%, var(--surface))" strokeWidth="9" strokeLinejoin="round" pointerEvents="none" />}
                <path aria-hidden data-picked={sel.pos} d={SHAPE[sel.pos].d} transform={at(sel.pos)} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" pointerEvents="none" />
              </svg>
              {FIELD_POS.map((p) => (
                <span key={p} aria-hidden className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-[3px] @sm/field:gap-[5px] figure leading-none whitespace-nowrap" style={{ left: `${(SHAPE[p].x / W) * 100}%`, top: `${(SHAPE[p].y / H) * 100}%`, color: on(p) ? inkOf(val(p), max) : 'var(--ink-2)' }}>
                  {on(p) && <span className="font-bold text-[20px] @sm/field:text-[28px]">{val(p)}</span>}
                  <span className="font-semibold text-[12px] @sm/field:text-[14px]">{p}</span>
                </span>
              ))}
            </div>
          </div>
          <div aria-live="polite" data-position={sel.pos} className="@5xl/pos:col-span-2 flex items-baseline gap-x-6 min-w-0">
            <h3 className="m-0 font-display font-bold text-[28px] leading-[1.3] text-ink whitespace-nowrap">{POS_WORD[sel.pos]}</h3>
            <dl className="m-0 flex items-baseline gap-x-6">
              <Told label={<>守備率{sel.tc > 0 && sel.tc < POS_SMALL_TC && '・樣本小'}</>} lead>{f3(sel.fpct)}</Told>
              <Told label="機會">{sel.tc}</Told>
              <Told label="失誤">{sel.e}</Told>
            </dl>
          </div>
          <div className="min-w-0 @2xl/pos:min-h-[var(--men)]">
            <PlayersThere rows={players} pos={sel.pos} onPlayer={onPlayer} />
            {players.length < sel.players.length && <MoreRows n={sel.players.length - players.length} unit="人" onClick={() => setAll('who')} />}
          </div>
          <div className="min-w-0 min-h-[var(--games-under)] @2xl/pos:col-span-2 @2xl/pos:min-h-[var(--games-2)] @5xl/pos:col-span-1 @5xl/pos:min-h-[var(--games)]">
            <p className="m-0 h-7 pb-1.5 flex items-end text-[14px] font-medium leading-[1.5] text-ink-2">{sel.e ? '有失誤的比賽' : '沒有失誤'}</p>
            {sel.e > 0 && (
              <ul className="m-0 p-0 list-none grid grid-cols-1 @2xl/pos:grid-cols-2 @2xl/pos:gap-x-9 @5xl/pos:grid-cols-1">
                {errorGames.map((g) => {
                  const game = gameOf(g.gameId), who = g.by.map((x) => (x.n > 1 ? `${x.name} ×${x.n}` : x.name))
                  return (
                    <li key={g.gameId} className="border-t border-border-strong">
                      <button type="button" onClick={() => onGame?.(g.gameId)} aria-label={`${game ? `${pointDate(game.date, multi)} 對 ${game.opponent}` : g.gameId}：${g.by.map((x) => `${x.name} ${x.n} 次`).join('、')}`}
                        className={cx('w-full min-h-[41px] py-1.5 px-0 grid items-center gap-x-1 bg-transparent text-left text-[17px] leading-[1.3] text-ink cursor-pointer hover:bg-surface-2', multi ? 'grid-cols-[5.6rem_minmax(0,1fr)_auto]' : 'grid-cols-[2.9rem_minmax(0,1fr)_auto]')}>
                        <span className="figure font-semibold">{game ? pointDate(game.date, multi) : ''}</span>
                        <span className="truncate">{game?.opponent ?? g.gameId}</span>
                        <span className="font-display font-bold text-right max-w-[11rem]">{who.map((w, i) => <span key={w} className="whitespace-nowrap">{i > 0 && '、'}{w}<wbr /></span>)}</span>
                      </button>
                    </li>
                  )
                })}
                {errorGames.length < sel.errorGames.length && <li><MoreRows n={sel.errorGames.length - errorGames.length} unit="場" onClick={() => setAll('games')} /></li>}
              </ul>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

const Told = ({ label, lead, children }: { label: ReactNode; lead?: boolean; children: ReactNode }) => (
  <div className="flex flex-col-reverse">
    <dt className="text-[14px] leading-[1.6] text-ink-2 whitespace-nowrap">{label}</dt>
    <dd className={cx('m-0 figure proportional-nums font-bold text-ink leading-none', lead ? 'text-[40px] -mb-px' : 'text-[28px]')}>{children}</dd>
  </div>
)

/** Who stood at the position: innings there, chances, errors, 守備率; a row opens the player. */
function PlayersThere({ rows, pos, onPlayer }: { rows: PosPlayer[]; pos: FieldPos; onPlayer?: (name: string) => void }) {
  return (
    <div className="@container">
      <FigureTable label={`${POS_WORD[pos]}：守過的人`} rows={rows} rowKey={(p) => p.name} onRow={onPlayer && ((p) => onPlayer(p.name))} rowLabel={(p) => `${p.name}：${ipDisplay(p.outs)} 局，${p.tc} 次機會，${p.e} 次失誤`}
        columns={[
          { key: 'name', head: '守過的人', width: nameWidth(rows.map((p) => p.name), 34), align: 'left', cell: (p) => <NameCell name={p.name} /> },
          { key: 'ip', head: '局', width: 17, cell: (p) => <Fig soft>{ipDisplay(p.outs)}</Fig> },
          { key: 'tc', head: '機會', width: 15, cell: (p) => <Fig soft={!p.tc}>{p.tc}</Fig> },
          { key: 'e', head: '失誤', width: 15, cell: (p) => <Fig soft={!p.e}>{p.e}</Fig> },
          { key: 'fpct', head: '守備率', cell: (p) => <Fig soft={!p.tc}>{f3(p.fpct)}</Fig> },
        ]} />
    </div>
  )
}

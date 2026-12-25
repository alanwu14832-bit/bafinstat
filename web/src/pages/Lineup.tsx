import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Reorder, useDragControls } from 'framer-motion'
import { ArrowDown, ArrowUp, Copy, Eraser, GripVertical, History, PenLine, Printer, Wand2, Image as ImageIcon } from 'lucide-react'
import { PageHeader } from '../components/layout/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { CloudPanel } from '../components/ui/CloudPanel'
import { Checkbox, Field } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { activeNames, candidateNames, PlayerChips, PlayerSelect } from '../components/ui/PlayerSelect'
import { RosterSortToggle, useRosterSort } from '../components/ui/RosterSortToggle'
import { PlateBadge } from '../components/ui/Scoreboard'
import { useDataStore } from '../store/data'
import { FIELD_POSITIONS, posNum } from '../data/types'
import { registrationByKey, registrationFor, registrationKey, unscheduledRegistrations } from '../data/registrations'
import { gameLabel, scheduledGames } from '../data/schedule'
import { POSITION_LABEL } from '../lib/fmt'
import { cx } from '../lib/format'
import { SPRING_OUT } from '../lib/motion'
import { localDate, slashDate } from '../lib/dates'
import { RestHint } from '../components/ui/RestHint'
import { OpponentScoutCard } from '../components/game/OpponentScoutCard'
import { gamesAgainst } from '../data/opponent'
import { LineupPostDialog } from '../components/ui/LineupPostDialog'
import { autoOrder, emptyLineup, lineupIssues, lastStarters, lineupText, placeInOrder, positionFirst, positionOf, readLineup, setDesignatedHitter, starters, toggleBench, withoutStarter, writeLineup, type FieldPos, type Lineup } from '../record/lineup'

/** Where each position's dropdown sits on the field (percent of the diagram box). */
const SPOTS: Record<FieldPos, { x: number; y: number }> = {
  LF: { x: 17, y: 22 }, CF: { x: 50, y: 11 }, RF: { x: 83, y: 22 },
  '3B': { x: 21, y: 55 }, SS: { x: 36, y: 40 }, '2B': { x: 64, y: 40 }, '1B': { x: 79, y: 55 },
  P: { x: 50, y: 64 }, C: { x: 50, y: 88 },
}

const benchTag = (l: Lineup) => (n: string) => (l.bench.includes(n) ? '（板凳）' : undefined)

function FieldDiagram({ lineup, namesAt, onPick }: { lineup: Lineup; namesAt: Record<FieldPos, string[]>; onPick: (pos: FieldPos, name: string) => void }) {
  const taken = useMemo(() => new Set([...Object.values(lineup.field), lineup.dh].filter(Boolean) as string[]), [lineup])
  return (
    <div className="relative w-full max-w-[640px] mx-auto aspect-[200/175]">
      <svg viewBox="0 0 200 175" className="absolute inset-0 w-full h-full" aria-hidden>
        <path d="M100 165 L8 73 A130 130 0 0 1 192 73 Z" fill="var(--surface-2)" stroke="var(--axis)" strokeWidth="1" />
        <path d="M100 165 L56 121 L100 77 L144 121 Z" fill="var(--surface-3)" stroke="var(--axis)" strokeWidth="1" />
        <path d="M100 165 L8 73 M100 165 L192 73" stroke="var(--axis)" strokeWidth="1" />
        <circle cx="100" cy="121" r="6" fill="var(--surface-2)" stroke="var(--axis)" strokeWidth="1" />
        {[[56, 121], [100, 77], [144, 121]].map(([x, y]) => <rect key={`${x}${y}`} x={x - 3} y={y - 3} width={6} height={6} transform={`rotate(45 ${x} ${y})`} fill="var(--surface)" stroke="var(--axis)" strokeWidth="0.8" />)}
        <rect x={97} y={162} width={6} height={6} transform="rotate(45 100 165)" fill="var(--surface)" stroke="var(--axis)" strokeWidth="0.8" />
      </svg>
      {FIELD_POSITIONS.map((p) => (
        <div key={p} className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1" style={{ left: `${SPOTS[p].x}%`, top: `${SPOTS[p].y}%` }}>
          <span className={cx('text-[11px] font-semibold leading-none px-1.5 py-0.5 rounded-[4px]', lineup.field[p] ? 'bg-ink text-bg' : 'bg-surface text-ink-2 border border-border')}>{posNum(p)}<span className="font-normal opacity-80 ml-1 hidden sm:inline">{POSITION_LABEL[p]}</span></span>
          <PlayerSelect size="sm" aria-label={`${p} ${POSITION_LABEL[p]}`} value={lineup.field[p] ?? ''} onChange={(n) => onPick(p, n)} names={namesAt[p]} taken={taken} tag={benchTag(lineup)} placeholder="—" className={cx('w-[84px] sm:w-[120px] md:w-[136px] shadow-[var(--shadow-card)]', lineup.field[p] && 'border-ink/40')} />
        </div>
      ))}
    </div>
  )
}

/** Phone layout: the diagram's dropdowns overlap below ~640px, so small screens get a straight list instead. */
function PositionList({ lineup, namesAt, onPick }: { lineup: Lineup; namesAt: Record<FieldPos, string[]>; onPick: (pos: FieldPos, name: string) => void }) {
  const taken = useMemo(() => new Set([...Object.values(lineup.field), lineup.dh].filter(Boolean) as string[]), [lineup])
  return (
    <ul className="rounded-[12px] border border-border divide-y divide-[var(--border)] overflow-hidden">
      {FIELD_POSITIONS.map((p) => (
        <li key={p} className="flex items-center gap-2.5 px-2.5 py-2 bg-surface">
          <span className={cx('w-12 shrink-0 text-center text-[12px] font-semibold leading-none px-1 py-1.5 rounded-[6px]', lineup.field[p] ? 'bg-ink text-bg' : 'bg-surface-2 text-ink-2')}>{posNum(p)}</span>
          <span className="w-12 shrink-0 text-[12px] text-muted">{POSITION_LABEL[p]}</span>
          <PlayerSelect aria-label={`${p} ${POSITION_LABEL[p]}`} value={lineup.field[p] ?? ''} onChange={(n) => onPick(p, n)} names={namesAt[p]} taken={taken} tag={benchTag(lineup)} placeholder="—"
            className={cx('flex-1 min-w-0', lineup.field[p] && 'border-ink/40')} />
        </li>
      ))}
    </ul>
  )
}

const arrow = 'size-11 pointer-fine:size-7 inline-flex items-center justify-center rounded text-ink-2 hover:text-ink hover:bg-surface-2 cursor-pointer aria-disabled:opacity-30 aria-disabled:cursor-default'

interface OrderItem { key: number; name: string }

/** One batting slot: drag by the grip (so the dropdown stays tappable), or use the arrows — on every screen, 44 px under a
 *  finger, and the keyboard's way (2026-12-22: a phone could only drag). At the ends an arrow stays in place, unavailable,
 *  so the keyboard's focus is not lost there. */
function OrderRow({ item, index, last, pos, names, taken, onPick, onMove }: { item: OrderItem; index: number; last: boolean; pos: string; names: string[]; taken: Set<string>; onPick: (name: string) => void; onMove: (d: number) => void }) {
  const controls = useDragControls()
  return (
    <Reorder.Item value={item} dragListener={false} dragControls={controls} as="li" transition={SPRING_OUT}
      className="relative flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 bg-surface border-b border-border last:border-b-0"
      whileDrag={{ scale: 1.015, boxShadow: 'var(--shadow-hover)', zIndex: 5, backgroundColor: 'var(--surface)' }}>
      <button type="button" tabIndex={-1} aria-label="拖曳調整棒次" title="拖曳調整棒次" onPointerDown={(e) => { e.preventDefault(); controls.start(e) }}
        className="size-9 pointer-fine:size-8 shrink-0 inline-flex items-center justify-center rounded-[6px] text-muted hover:text-ink hover:bg-surface-2 cursor-grab active:cursor-grabbing touch-none select-none">
        <GripVertical className="size-4" />
      </button>
      <PlateBadge size={28} active={!!item.name}>{index + 1}</PlateBadge>
      <PlayerSelect size="sm" aria-label={`第 ${index + 1} 棒`} value={item.name} onChange={onPick} names={names} taken={taken} placeholder="—" className="flex-1 min-w-0" />
      <span className={cx('w-10 sm:w-[48px] shrink-0 text-center text-[12px] font-medium tnum', pos ? 'text-ink' : 'text-critical-text')}>{item.name ? (pos ? posNum(pos) : '無守位') : ''}</span>
      <div className="flex shrink-0 -mr-1 sm:mr-0">
        <button type="button" aria-label={`第 ${index + 1} 棒${item.name ? ` ${item.name}` : ''} 上移`} onClick={() => onMove(-1)} aria-disabled={index === 0} className={arrow}><ArrowUp className="size-4 pointer-fine:size-3.5" /></button>
        <button type="button" aria-label={`第 ${index + 1} 棒${item.name ? ` ${item.name}` : ''} 下移`} onClick={() => onMove(1)} aria-disabled={last} className={arrow}><ArrowDown className="size-4 pointer-fine:size-3.5" /></button>
      </div>
    </Reorder.Item>
  )
}

export function LineupPage() {
  const navigate = useNavigate()
  const cloud = useDataStore((s) => s.cloud)
  const base = useDataStore((s) => s.base)
  const registrations = useDataStore((s) => s.registrations)
  const [lineup, setLineup] = useState<Lineup>(() => readLineup() ?? emptyLineup())
  // which game this lineup is for decides whose names are offered (that tournament's 報名名單, when there is one)
  const scheduled = useMemo(() => scheduledGames(base.games), [base.games])
  const game = useMemo(() => base.games.find((g) => g.id === lineup.gameId), [base.games, lineup.gameId])
  // a 報名名單 whose games are not on the schedule yet (新生盃 entered early) can be picked on its own
  const listOnly = useMemo(() => unscheduledRegistrations(registrations, scheduled), [registrations, scheduled])
  const reg = useMemo(() => (game ? registrationFor(registrations, game) : registrationByKey(registrations, lineup.regKey)), [registrations, game, lineup.regKey])
  const sortMode = useRosterSort()
  const names = useMemo(() => candidateNames(base.roster, reg, sortMode), [base.roster, reg, sortMode])
  const namesAt = useMemo(() => Object.fromEntries(FIELD_POSITIONS.map((p) => [p, positionFirst(names, base.roster, p)])) as Record<FieldPos, string[]>, [names, base.roster])
  const listed = !!reg?.players.length
  const last = useMemo(() => lastStarters(base), [base])
  // 對手情蒐: when this lineup is for a game against an opponent we have played before
  const scoutFor = useMemo(() => (game && game.opponent.trim() && gamesAgainst(base, game.opponent).length ? game.opponent : ''), [base, game])
  // stable keys per batting slot so drag reordering animates the right rows (blank slots have no name to key on)
  const [keys, setKeys] = useState<number[]>(() => Array.from({ length: 9 }, (_, i) => i))
  const [msg, setMsg] = useState<string | null>(null)
  const [post, setPost] = useState(false)
  const canEdit = !cloud.configured || (!!cloud.user && cloud.isEditor)
  // every change stays on this device, so the lineup survives a refresh and is waiting on the 紀錄比賽 page
  useEffect(() => { if (lineup.updatedAt) writeLineup(lineup) }, [lineup])
  const update = (fn: (l: Lineup) => Lineup) => setLineup((l) => ({ ...fn(l), updatedAt: new Date().toISOString() }))
  const pick = (pos: FieldPos, name: string) => update((l) => {
    const field = { ...l.field }
    // a player can only stand in one spot: moving them clears the old one
    for (const p of FIELD_POSITIONS) if (name && field[p] === name) delete field[p]
    if (name) field[pos] = name; else delete field[pos]
    const dh = name && l.dh === name ? '' : l.dh
    // a starter is never on the bench too
    return { ...l, field, dh, bench: l.bench.filter((n) => n !== name) }
  })
  // the DH takes over the pitcher's batting slot (and gives it back when the DH is dropped)
  const setDh = (name: string) => update((l) => setDesignatedHitter(l, name))
  const setOrder = (i: number, name: string) => update((l) => placeInOrder(l, i, name))
  // the last game's order and positions; the game picked, the bench and the re-entry rule stay
  const bringLast = () => {
    if (!last || ((lineup.order.some(Boolean) || Object.keys(lineup.field).length > 0) && !window.confirm('用上一場的守位和打序換掉現在排的？'))) return
    update((l) => { const next = { ...l, field: last.field, dh: last.dh, order: last.order }; return { ...next, bench: withoutStarter(l.bench, next) } })
    setMsg(`已帶入 ${slashDate(last.game.date)} 對 ${last.game.opponent} 的先發`)
  }
  const move = (i: number, d: number) => {
    const j = i + d
    if (j < 0 || j >= lineup.order.length) return
    setKeys((k) => { const n = k.slice(); [n[i], n[j]] = [n[j], n[i]]; return n })
    update((l) => { const order = l.order.slice(); [order[i], order[j]] = [order[j], order[i]]; return { ...l, order } })
  }
  const items: OrderItem[] = useMemo(() => keys.map((key, i) => ({ key, name: lineup.order[i] ?? '' })), [keys, lineup.order])
  const reorder = (next: OrderItem[]) => { setKeys(next.map((x) => x.key)); update((l) => ({ ...l, order: next.map((x) => x.name) })) }
  const issues = useMemo(() => lineupIssues(lineup, base.roster, { games: base.games, eligible: listed ? new Set(names) : undefined }), [lineup, base.roster, base.games, listed, names])
  const inOrder = useMemo(() => new Set(lineup.order.filter(Boolean)), [lineup.order])
  // bench chips: active players who do not start, plus anyone already on the bench (so they can be taken off)
  const benchNames = useMemo(() => {
    const active = activeNames(base.roster)
    const start = new Set(starters(lineup))
    return [...new Set([...names.filter((n) => active.has(n) && !start.has(n)), ...withoutStarter(lineup.bench, lineup)])]
  }, [names, base.roster, lineup])
  const benchCount = withoutStarter(lineup.bench, lineup).length
  const copy = async () => {
    try { await navigator.clipboard.writeText(lineupText(lineup, game?.opponent)); setMsg('已複製陣容文字，可以貼到群組') } catch { setMsg('這個瀏覽器不允許複製，請手動選取') }
  }
  // 陣容卡: the print page reads the lineup saved on this device, so save it first
  const toPrint = () => { writeLineup({ ...lineup, updatedAt: lineup.updatedAt || new Date().toISOString() }); navigate('/print/lineup') }
  const toRecord = () => { writeLineup({ ...lineup, updatedAt: new Date().toISOString() }); navigate(lineup.gameId ? `/record?game=${encodeURIComponent(lineup.gameId)}` : '/record') }
  const REG = 'reg:'
  const pickValue = lineup.gameId || (lineup.regKey ? REG + lineup.regKey : '')
  const pickGame = (v: string) => update((l) => (v.startsWith(REG) ? { ...l, gameId: '', regKey: v.slice(REG.length) } : { ...l, gameId: v, regKey: '' }))
  const gameOptions = [
    { value: '', label: '未指定（不依賽事篩選）' },
    // a game recorded, cancelled or deleted since it was picked stays visible so the warning below makes sense
    ...(lineup.gameId && !scheduled.some((g) => g.id === lineup.gameId) ? [{ value: lineup.gameId, label: game ? `${gameLabel(game)}・${game.status === 'cancelled' ? '已取消' : '已紀錄'}` : `${lineup.gameId}・賽程裡找不到` }] : []),
    ...scheduled.map((g) => ({ value: g.id, label: gameLabel(g) })),
    ...listOnly.map((r) => ({ value: REG + registrationKey(r.season, r.tournament), label: `${r.season} ${r.tournament}` })),
    // a list deleted (or since scheduled) after it was picked stays visible, like a game above
    ...(!lineup.gameId && lineup.regKey && !listOnly.some((r) => registrationKey(r.season, r.tournament) === lineup.regKey)
      ? [{ value: REG + lineup.regKey, label: `${lineup.regKey.replace('|', ' ')}${reg ? '' : '・報名名單已刪除'}` }] : []),
  ]
  const poolHint = game
    ? listed ? `依「${reg!.season} ${reg!.tournament}」報名名單（${reg!.players.length} 人）` : '這個賽事還沒有報名名單，列出全隊'
    : lineup.regKey
      ? listed ? `依「${reg!.season} ${reg!.tournament}」報名名單（${reg!.players.length} 人）` : '這份報名名單還沒有人，列出全隊'
      : '未選比賽：列出全隊'

  if (!canEdit) {
    return (
      <>
        <PageHeader title="先發陣容" description="紀錄員登入後，選好是哪一場，在球場圖上排守位、打序與板凳，再一鍵帶到紀錄比賽。" />
        <div className="max-w-md"><CloudPanel /></div>
      </>
    )
  }
  return (
    <>
      <PageHeader title="先發陣容" description="先選這份陣容是哪一場，再排守位、打序，最後勾今天有到的板凳；陣容會存在這台裝置，開始紀錄比賽時自動帶入。手機是清單、電腦是球場圖。"
        actions={<div className="flex items-center gap-2 flex-wrap"><RosterSortToggle />{last && <Button variant="ghost" size="sm" icon={<History />} onClick={bringLast} title={`${slashDate(last.game.date)} 對 ${last.game.opponent}`}>帶入上一場</Button>}<Button variant="ghost" size="sm" icon={<Copy />} onClick={() => void copy()}>複製文字</Button><Button variant="ghost" size="sm" icon={<ImageIcon />} onClick={() => setPost(true)} title="做一張 STARTING LINEUP 的 Instagram 貼文">IG 貼文</Button><Button variant="ghost" size="sm" icon={<Printer />} onClick={toPrint} title="印出先發名單（A4 直式，可印 2 份裁開）">列印陣容卡</Button><Button variant="primary" size="sm" icon={<PenLine />} onClick={toRecord}>帶到紀錄比賽</Button></div>} />
      {msg && <div role="status" className="rounded-[var(--radius-sm)] border border-border bg-surface-2 px-3 py-2.5 text-[13px] text-ink">{msg}</div>}
      <Card bodyClassName="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-end gap-2 sm:gap-4">
          <Field label="這份陣容是哪一場" className="sm:w-[420px]"><Select value={pickValue} onChange={(e) => pickGame(e.target.value)} options={gameOptions} className="w-full" /></Field>
          <span className="text-[12px] text-muted sm:pb-2">{poolHint}</span>
        </div>
      </Card>
      <div className="grid grid-cols-1 roomy:grid-cols-12 gap-4 md:gap-5 items-start">
        <Card className="roomy:col-span-7" title="守備陣容" subtitle="每個守位選一個人；同一人只會站一個位置" bodyClassName="p-3 sm:p-5">
          <div className="sm:hidden"><PositionList lineup={lineup} namesAt={namesAt} onPick={pick} /></div>
          <div className="hidden sm:block"><FieldDiagram lineup={lineup} namesAt={namesAt} onPick={pick} /></div>
          {/* 投手休息表: is the pitcher picked rested enough for this game's date (Pitch Smart 建議, a reminder only) */}
          {lineup.field.P && <RestHint name={lineup.field.P} asOf={game?.date ?? localDate()} excludeGameId={game && !game.status ? game.id : undefined} className="mt-3" />}
          <div className="mt-4 pt-4 border-t border-border flex items-center gap-3 flex-wrap">
            <span className="text-[12px] font-medium text-ink-2">指定打擊 DH</span>
            <PlayerSelect size="sm" aria-label="DH 指定打擊" value={lineup.dh} onChange={setDh} names={names} placeholder="不用 DH" className="w-[160px]" />
            <span className="text-[12px] text-muted">選了 DH 會自動取代投手的棒次；取消 DH 投手會回到那一棒</span>
            <Button variant="ghost" size="sm" icon={<Eraser />} className="ml-auto" onClick={() => { if (window.confirm('清空守位、打序與板凳？（選的比賽會保留）')) update((l) => ({ ...emptyLineup(), gameId: l.gameId, regKey: l.regKey })) }}>全部清空</Button>
          </div>
        </Card>
        <Card className="roomy:col-span-5 roomy:row-span-2" title="打序" subtitle="按住左邊的把手拖曳，或按上下箭頭換棒次；先排好守位再按「依守位填入」" flush bodyClassName="overflow-visible!"
          action={<div className="flex items-center gap-1.5"><Button variant="ghost" size="sm" icon={<Wand2 />} onClick={() => update(autoOrder)}>依守位填入</Button><Button variant="ghost" size="sm" onClick={() => update((l) => ({ ...l, order: l.order.map(() => '') }))}>清空打序</Button></div>}>
          <Reorder.Group as="ol" axis="y" values={items} onReorder={reorder} className="flex flex-col">
            {items.map((item, i) => (
              <OrderRow key={item.key} item={item} index={i} last={i === items.length - 1} pos={positionOf(lineup, item.name)} names={names} taken={inOrder}
                onPick={(v) => setOrder(i, v)} onMove={(d) => move(i, d)} />
            ))}
          </Reorder.Group>
          <div className="px-4 py-3 border-t border-border flex flex-col gap-2">
            {issues.length ? issues.map((t) => <div key={t} className="text-[12px] text-warning-text flex items-start gap-1.5"><span className="mt-[5px] size-1.5 rounded-full bg-warning shrink-0" />{t}</div>) : <Badge variant="good">陣容完整</Badge>}
            <div className="text-[12px] text-muted">{lineup.updatedAt ? `已存在這台裝置・${new Date(lineup.updatedAt).toLocaleString('zh-TW')}` : '還沒開始排'}</div>
          </div>
        </Card>
        <Card className="roomy:col-span-7" title="板凳（今天有到）" subtitle="先發以外、今天到場可以上場的人；帶到紀錄比賽後，換人時會優先列出"
          action={<div className="flex items-center gap-1.5"><Badge variant={benchCount ? 'neutral' : 'outline'}>{benchCount} 人</Badge><Button variant="ghost" size="sm" onClick={() => update((l) => ({ ...l, bench: withoutStarter([...new Set([...l.bench, ...benchNames])], l) }))}>全選</Button><Button variant="ghost" size="sm" onClick={() => update((l) => ({ ...l, bench: [] }))}>清除</Button></div>}>
          <PlayerChips names={benchNames} selected={lineup.bench} onToggle={(n) => update((l) => toggleBench(l, n))} empty="先發以外沒有其他現役球員" />
          <div className="mt-4 pt-3 border-t border-border"><Checkbox label="允許被換下的球員再上場" className="min-h-9 pointer-fine:min-h-7" checked={lineup.reentry} onChange={(v) => update((l) => ({ ...l, reentry: v }))} /></div>
        </Card>
      </div>
      {scoutFor && <OpponentScoutCard ds={base} opponent={scoutFor} />}
      {post && <LineupPostDialog open onClose={() => setPost(false)} lineup={lineup} game={game} />}
    </>
  )
}

import { Link } from 'react-router-dom'
import { FIELD_POS, POS_WORD, type FieldPos, type PosPlayer } from '../../data/fieldingView'
import { ipDisplay } from '../../data/stats'
import { f3, pct } from '../../lib/fmt'
import { cx } from '../../lib/format'
import { Lead, Seams } from './Lead'
import { Plate } from './Plate'
import { StatHint } from './StatHint'

/** The seams of 投球's opening, where nobody stands on the field (on a phone further out: the sentence is longer). */
const Bare = () => (
  <>
    <Seams h={400} half={230} className="top-0 left-[74%]! hidden @5xl/lead:block" />
    <Seams w={820} h={330} half={150} r={620} gap={18} className="top-0 left-[78%]! hidden @2xl/lead:block @5xl/lead:hidden" />
    <Seams w={390} h={300} half={74} r={480} gap={17} opacity={0.2} className="top-0 left-[111%]! @2xl/lead:hidden" />
  </>
)

/* The field is the live board's (BoardField in components/live/ScoreBoard.tsx: the fan, the diamond and the bases on a 200 × 184
   drawing), its lines thinner: here they are the ground the nine stand on, not the play. (The catcher stands on home plate.) */
const FAN = 'M100 168L8 76Q100 -36 192 76Z', DIAMOND = 'M100 168L150 118L100 68L50 118Z'
const BASES = [[150, 118], [100, 68], [50, 118]] as const
/** Where each of the nine stands on that drawing: two names of six characters side by side do not touch, on the narrowest phone either. */
const AT: Record<FieldPos, readonly [number, number]> = {
  LF: [48, 62], CF: [100, 38], RF: [152, 62], SS: [70, 93.5], '2B': [130, 93.5], '3B': [33, 122], '1B': [167, 122], P: [100, 125], C: [100, 168.5],
}
/** the code stands beside the plate, on the side where no line runs through it */
const RIGHT = new Set<FieldPos>(['LF', '2B', '1B'])
const GRASS = 'color-mix(in srgb, var(--board-ink) 4.5%, var(--board))'
/** (the words over the lines keep a little of the ground round them: the field's, or the board's outside it) */
const clear = (pos: FieldPos) => { const g = pos === '3B' || pos === '1B' || pos === 'C' ? 'var(--board)' : GRASS; return { textShadow: `0 0 3px ${g}, 0 0 3px ${g}, 0 0 5px ${g}` } }

/** 守最多局的人: the nine on the field, each a number on its plate. A position nobody has played keeps an empty place. */
function Nine({ nine, only, numbers, onPick, className }: { nine: Record<FieldPos, PosPlayer | null>; only: string[]; numbers: Map<string, string | undefined>; onPick: (name: string) => void; className?: string }) {
  const code = (pos: FieldPos) => <span aria-hidden className={cx('figure absolute top-1/2 -translate-y-1/2 mx-[5px] @2xl/lead:mx-1.5 text-[12px] font-semibold leading-none text-[var(--board-soft)]', RIGHT.has(pos) ? 'left-full' : 'right-full')} style={clear(pos)}>{pos}</span>
  const plate = 'w-8 h-7 @2xl/lead:w-10 @2xl/lead:h-[34px]'
  return (
    <div className={cx('relative aspect-[200/184]', className)}>
      <svg aria-hidden viewBox="0 0 200 184" fill="none" className="absolute inset-0 size-full block overflow-visible">
        <path d={FAN} fill={GRASS} stroke="color-mix(in srgb, var(--board-ink) 26%, transparent)" strokeWidth="1" strokeLinejoin="round" />
        <path d={DIAMOND} stroke="color-mix(in srgb, var(--board-ink) 28%, transparent)" strokeWidth="1" />
        <g fill="var(--board)" stroke="color-mix(in srgb, var(--board-ink) 46%, transparent)" strokeWidth="1">
          {BASES.map(([x, y]) => <rect key={x} x={x - 5} y={y - 5} width="10" height="10" transform={`rotate(45 ${x} ${y})`} />)}
        </g>
      </svg>
      <ul className="absolute inset-0 m-0 p-0 list-none">
        {FIELD_POS.map((pos) => {
          const [x, y] = AT[pos], man = nine[pos]
          return (
            <li key={pos} data-pos={pos} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x / 2}%`, top: `${y / 1.84}%` }}>
              {man ? (
                <button type="button" data-row-key={man.name} aria-label={`${POS_WORD[pos]} ${man.name}，守 ${ipDisplay(man.outs)} 局`} onClick={() => onPick(man.name)}
                  className="group/man tap-44 block p-0 bg-transparent text-[var(--board-ink)] cursor-pointer">
                  <span className="relative block w-fit mx-auto">{code(pos)}<Plate className={cx('flex! text-[17px] @2xl/lead:text-[20px]', plate)}>{numbers.get(man.name) || [...man.name][0]}</Plate></span>
                  <span className={cx('block mt-0.5 font-display font-bold text-[14px] @2xl/lead:text-[17px] leading-[1.25] whitespace-nowrap group-hover/man:underline underline-offset-4 decoration-1', [...man.name].length > 6 && 'max-w-[6.4em] truncate')} style={clear(pos)}>{man.name}</span>
                </button>
              ) : (
                <span className="block pb-5 @2xl/lead:pb-6"><span className="relative block w-fit">{code(pos)}<Plate tone="slot" className={cx('flex!', plate)} /></span><span className="sr-only">{POS_WORD[pos]}：{only.length && !only.includes(pos) ? '不在篩選裡' : '還沒有人守過'}</span></span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * 守備的開場 (2026-12-24): 我隊守備率 is the page's one large figure, four more under it, and beside them the nine on the field: at each position
 * the player who has stood there the most innings in the games shown (`mostAt`). Every figure leads to where it is told; a man opens his summary.
 */
export function FieldingLead({ title, games, only, nine, numbers, tc, fpct, errors, dp, sb, cs, catchers, onPick }: {
  title: string; /** how many games the page shows */ games: number; /** the 守位 filter (none: every position): the figures are of those positions */ only: string[]
  /** null: these games have no fielding on record */ nine: Record<FieldPos, PosPlayer | null> | null
  numbers: Map<string, string | undefined>
  tc: number; fpct: number | null; errors: number; dp: number; /** steals let through, and runners thrown out */ sb: number; cs: number
  /** somebody caught in these games: the page has a 捕手 card */ catchers: boolean
  onPick: (name: string) => void
}) {
  if (!nine) return (
    <Lead title={title} art={<Bare />} bodyClassName="flex items-end h-[200px] pb-6 @2xl/lead:h-[240px] @2xl/lead:pb-[34px]">
      <p className="m-0 font-display font-bold text-[28px] @2xl/lead:text-[40px] leading-[1.3]">{only.length ? '這個守位' : games === 1 ? '這場' : <>這 <span className="figure">{games}</span> 場</>}沒有守備紀錄</p>
    </Lead>
  )
  const rate = f3(fpct)
  const figures: Array<{ label: string; value: string; to: string; title?: string }> = [
    { label: '守備機會', value: String(tc), to: '?sort=tc#stats', title: '刺殺＋助殺＋失誤' },
    { label: '失誤', value: String(errors), to: '#errors' },
    { label: '雙殺', value: String(dp), to: '?sort=dp#stats' },
    // (a 守位 filter without the catcher: there is no 阻殺率 to say)
    ...(catchers ? [{ label: '阻殺率', value: pct(sb + cs ? cs / (sb + cs) : null), to: '#catchers', title: `阻殺 ÷（被盜＋阻殺）：${cs}／${sb + cs}` }] : []),
  ]
  return (
    <Lead title={title} bodyClassName="flex flex-col pt-4 pb-5 @2xl/lead:h-[360px] @2xl/lead:pt-[26px] @2xl/lead:pb-6 @5xl/lead:h-[400px] @5xl/lead:pb-[26px]">
      <Link to="?sort=fpct#stats" aria-label={`我隊守備率 ${rate}`} className="self-start">
        <span className="block font-display font-bold text-[14px] @2xl/lead:text-[20px] leading-[1.4]">我隊守備率</span>
        {/* (a figure's own side bearing taken back, so it stands under the words) */}
        <span className="figure proportional-nums block font-bold text-[88px] @5xl/lead:text-[136px] leading-none tracking-[-0.02em]" style={{ marginLeft: rate.startsWith('1') ? '-0.06em' : '-0.03em' }}>{rate}</span>
      </Link>
      <ul className="mt-6 @2xl/lead:mt-auto flex justify-between @2xl/lead:justify-start @2xl/lead:gap-x-10 @5xl/lead:gap-x-14">
        {figures.map((f) => (
          <li key={f.label}>
            <Link to={f.to} className="tap-44 block">
              <span className="figure proportional-nums block font-bold text-[28px] @5xl/lead:text-[40px] leading-none">{f.value}</span>
              <span className="block text-[14px] leading-[1.6] text-[var(--board-soft)]">{f.title ? <StatHint hint={{ title: f.label, text: f.title }} tab={false}>{f.label}</StatHint> : f.label}</span>
            </Link>
          </li>
        ))}
      </ul>
      <section aria-label="守最多局的人" className="relative mt-6 @2xl/lead:mt-0 @2xl/lead:absolute @2xl/lead:inset-y-0 @2xl/lead:right-[calc(var(--page-x)+var(--card-x))] @2xl/lead:w-1/2">
        <p aria-hidden className="m-0 absolute left-0 top-0 @2xl/lead:left-auto @2xl/lead:right-0 @2xl/lead:top-[26px] text-[14px] leading-[1.6] text-[var(--board-soft)]">守最多局的人</p>
        <Nine nine={nine} only={only} numbers={numbers} onPick={onPick} className="mx-auto w-[min(100%,316px)] @2xl/lead:absolute @2xl/lead:left-1/2 @2xl/lead:-translate-x-1/2 @2xl/lead:-top-4 @2xl/lead:w-[390px] @5xl/lead:-top-[18px] @5xl/lead:w-[440px]" />
      </section>
    </Lead>
  )
}

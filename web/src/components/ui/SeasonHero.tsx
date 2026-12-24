import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { cx } from '../../lib/format'
import { f3, signed } from '../../lib/fmt'
import { RollingNumber } from '../motion/RollingNumber'
import { Reveal } from '../motion/Reveal'
import { HERO_STAGE_DRAWN, HERO_TITLE_DRAWN, HeroPlanes } from './HeroArt'
import { HERO, heroArrived } from '../../config/hero'
import { useDepthScroll } from '../../hooks/useDepthScroll'
import type { Story } from '../../data/stories'
import { isSuspendedGame } from '../../data/liveGames'
import { finishedSummaries, liveText, teamSummary, type GameSummary, type TeamSummary } from '../../data/stats'
import { recordWords } from '../../data/seasonBoard'
import { LiveDot } from './ResultBadge'
import { SeasonBoard, SeasonBoardWaiting } from './SeasonBoard'
import type { Game } from '../../data/types'

export function StoryCard({ s, i, link = true }: { s: Story; i: number; link?: boolean }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className={cx('text-[11px] font-semibold tracking-[0.08em]', s.tone === 'bad' ? 'text-critical-text' : 'text-accent-text')}>{s.kicker}</span>
        {s.player && link && <ArrowUpRight aria-hidden className="size-3.5 text-muted opacity-0 -translate-x-0.5 transition-[opacity,translate] duration-[var(--dur-base)] group-hover:opacity-100 group-hover:translate-x-0" />}
      </div>
      {s.figure && <div className="figure text-[30px] font-bold leading-none text-ink mt-2">{s.figure}</div>}
      <p className="text-[13px] text-ink-2 leading-snug mt-2">{s.text}</p>
    </>
  )
  const cls = 'group relative block h-full p-4 md:px-5 md:py-4 rounded-[var(--radius-sm)] bg-[color-mix(in_srgb,var(--surface)_72%,transparent)] ring-1 ring-[var(--border)] backdrop-blur-[2px]'
  return (
    <Reveal delay={0.06 * i} y={6} className="min-w-0 h-full">
      {s.player && link ? <Link to={`/players?player=${encodeURIComponent(s.player)}`} className={cx(cls, 'lift')}>{body}</Link> : <div className={cls}>{body}</div>}
    </Reveal>
  )
}

/** Stories side by side; phones swipe through them (the row bleeds to the card's 20px edge) with dots under the row saying which one is in view. */
export function StoryRow({ stories, link = true, className }: { stories: Story[]; link?: boolean; className?: string }) {
  const row = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const n = stories.length
  // the card whose left edge is nearest the row's left edge; the last one when the row is scrolled to its end
  const read = () => {
    const box = row.current
    if (!box) return
    if (box.scrollWidth - box.clientWidth - box.scrollLeft < 4 && box.scrollLeft > 0) { setAt(n - 1); return }
    const left = box.getBoundingClientRect().left
    let best = 0, gap = Infinity
    Array.from(box.children).forEach((c, i) => { const d = Math.abs(c.getBoundingClientRect().left - left - 20); if (d < gap) { gap = d; best = i } })
    setAt(best)
  }
  const go = (i: number) => {
    const box = row.current, card = box?.children[i] as HTMLElement | undefined
    if (box && card) box.scrollTo({ left: card.offsetLeft - 20, behavior: 'smooth' })
  }
  return (
    <div className={className}>
      <div ref={row} onScroll={read} className={cx('-mx-5 px-5 pb-1 -mb-1 flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:px-0 sm:grid sm:overflow-visible',
        n >= 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : n === 3 ? 'sm:grid-cols-3' : n === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-1')}>
        {stories.map((s, i) => <div key={s.id} className={cx('snap-start shrink-0 sm:w-auto', n === 1 ? 'w-full' : 'w-[74%]')}><StoryCard s={s} i={i} link={link} /></div>)}
      </div>
      {n > 1 && (
        <div className="sm:hidden mt-3 flex justify-center" role="group" aria-label={`看點：第 ${at + 1} 則，共 ${n} 則`}>
          {stories.map((s, i) => (
            // a 6px dot inside a 24 × 28px button
            <button key={s.id} type="button" onClick={() => go(i)} aria-label={`第 ${i + 1} 則`} aria-current={i === at ? 'true' : undefined} data-press="none" className="w-6 h-7 inline-flex items-center justify-center cursor-pointer">
              <span className={cx('h-1.5 rounded-full transition-[width,background-color] duration-[var(--dur-base)] motion-reduce:transition-none', i === at ? 'w-4 bg-accent' : 'w-1.5 bg-[var(--border-strong)]')} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** The team photo plane: fades in once it has loaded over the drawn ground, and travels the least (it is the far wall). */
function HeroPhoto({ onError }: { onError: () => void }) {
  // a photo that came ahead of the page (config/hero.ts) is shown at once: fading in what is already here only delays it
  const [loaded, setLoaded] = useState(heroArrived)
  return (
    <picture>
      {HERO.mobile && <source media="(max-width: 639px)" srcSet={HERO.mobile} />}
      <img src={HERO.photo} alt="" decoding="async" draggable={false} onLoad={() => setLoaded(true)} onError={onError}
        ref={(img) => { if (img?.complete && img.naturalWidth > 0) setLoaded(true) }}
        className={cx('absolute left-0 -top-[4%] w-full h-[108%] max-w-none object-cover transition-opacity duration-700 motion-reduce:transition-none', loaded ? 'opacity-100' : 'opacity-0')}
        style={{ objectPosition: HERO.focus, translate: '0 calc(var(--hp, 0) * 4%)', scale: 'calc(1 + var(--hp, 0) * 0.04)' }} />
    </picture>
  )
}

/** the opening has been on the screen without its numbers: its words do not fade in a second time when they come */
let opened = false

/** The opening's picture with the team's name (the page's h1) and what is under it, running out into the board's dark ground.
 *  The words sit on the wash below the faces. */
function HeroStage({ title, line, children }: { title: string; line?: ReactNode; children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null)
  useDepthScroll(stage)
  const [photo, setPhoto] = useState(!!HERO.photo)
  const [still] = useState(() => opened)
  const words = (
    <>
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <h1 className={cx('font-black text-[28px] @2xl/lead:text-[40px] leading-[1.3] text-balance', !photo && HERO_TITLE_DRAWN)}>{title}</h1>
        {line}
      </div>
      {children}
    </>
  )
  return (
    <div ref={stage} data-hero={photo ? 'photo' : 'drawn'} className={cx('relative isolate flex flex-col justify-end', photo ? 'min-h-[346px] @2xl/lead:min-h-[400px] @5xl/lead:min-h-[462px]' : HERO_STAGE_DRAWN)}>
      <HeroPlanes photo={photo ? <HeroPhoto onError={() => setPhoto(false)} /> : undefined} />
      <div aria-hidden className={cx('absolute inset-0', photo
        ? 'bg-[linear-gradient(180deg,transparent_28%,color-mix(in_srgb,var(--board)_62%,transparent)_60%,var(--board)_96%)] @2xl/lead:bg-[linear-gradient(180deg,transparent_34%,color-mix(in_srgb,var(--board)_55%,transparent)_66%,var(--board)_100%),linear-gradient(90deg,color-mix(in_srgb,var(--board)_62%,transparent),transparent_58%)]'
        : 'bg-[linear-gradient(180deg,transparent_82%,var(--board)_100%)]')} />
      <div className="lead-in pt-6 pb-2 @2xl/lead:pb-2.5">
        {still ? words : <Reveal y={10}>{words}</Reveal>}
      </div>
    </div>
  )
}

/** One figure of the opening with its name under it. */
const Side = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col-reverse gap-1 @5xl/lead:gap-[7px]">
    <dt className="font-medium text-[14px] leading-[1.2] whitespace-nowrap">{label}</dt>
    <dd className="[font-family:var(--font-figure)] lining-nums m-0 font-bold text-[28px] @5xl/lead:text-[40px] leading-none">{children}</dd>
  </div>
)
/** the record's size: the page's one largest figure; five digits (12–10–2) are too wide for a small phone at 88 */
const RECORD = 'text-[88px] @5xl/lead:text-[136px]'

/** The opening before the first data (2026-12-22): the team's picture and name need none, so a first visit starts with
 *  them; the record's and the board's places are kept, so nothing moves when the numbers come. */
export function SeasonHeroWaiting({ title }: { title: string }) {
  useEffect(() => { opened = true }, [])
  const bar = 'block rounded-[6px] bg-[var(--board-line)] animate-pulse motion-reduce:animate-none'
  return (
    <section data-board aria-label="球季概況" aria-busy="true" className="lead @container/lead">
      <HeroStage title={title}>
        <div aria-hidden className={cx('mt-1.5 @5xl/lead:mt-2.5 flex items-end gap-6 @5xl/lead:gap-12', RECORD)}>
          <span className={cx(bar, 'h-[0.72em] w-[2.1em] mt-[0.11em] mb-[calc(0.1625em+16.5px)]')} />
          <span className={cx(bar, 'h-7 w-24 mb-6 @5xl/lead:w-40')} />
        </div>
      </HeroStage>
      <SeasonBoardWaiting />
    </section>
  )
}

/**
 * Top of the overview (2026-12-24, the art direction): the team photo from edge to edge (or the drawn backdrop while there is none) with
 * the team's name and its record, the page's one largest figure, and right under it on the same dark ground the season as one line
 * score (SeasonBoard). The planes part slightly as the page scrolls.
 */
export function SeasonHero({ summary, summaries, next, title }: { summary: TeamSummary; summaries: GameSummary[]; next?: Game; title: string }) {
  // the numbers beside the record count the same games: a game being recorded is in none of them (戰績先不算)
  const done = useMemo(() => (summary.live ? teamSummary(finishedSummaries(summaries)) : summary), [summary, summaries])
  const playing = summaries.some((s) => s.result === 'live' && !isSuspendedGame(s.game.id))
  const parts = [{ n: summary.w, w: '勝' }, { n: summary.l, w: '敗' }, ...(summary.t ? [{ n: summary.t, w: '和' }] : [])]
  const long = parts.reduce((a, p) => a + String(p.n).length, 0) >= 5
  return (
    <section data-board aria-label="球季概況" className="lead @container/lead">
      <HeroStage title={title} line={summary.live > 0 && (
        <p className="inline-flex items-center gap-1.5 text-[14px] font-medium">{playing && <LiveDot />}{summary.live > 1 ? `${summary.live} 場` : ''}{playing ? liveText() : '保留中'}，戰績先不算</p>
      )}>
        <div className="mt-1.5 @5xl/lead:mt-2.5 flex items-end justify-between gap-x-3 @2xl/lead:justify-start @2xl/lead:gap-x-10 @5xl/lead:gap-x-12">
          <div role="img" aria-label={`戰績 ${recordWords(summary)}`} className={cx('[font-family:var(--font-figure)] lining-nums shrink-0 flex items-start font-bold leading-[0.94] tracking-[-0.02em]', RECORD, long && '@max-[23.75rem]/lead:text-[60px]')}>
            {parts.map((p, i) => (
              <div key={p.w} className="flex items-start">
                {i > 0 && <span className="px-[0.03em]">–</span>}
                <div className="flex flex-col items-center gap-[0.05em]">
                  <RollingNumber fit text={String(p.n)} className="-my-[0.03em]" />
                  <span className="font-medium text-[14px] leading-[1.2] tracking-normal [font-family:var(--font-body)]">{p.w}</span>
                </div>
              </div>
            ))}
          </div>
          <dl className="m-0 min-w-0 flex flex-wrap gap-x-[18px] gap-y-2 @2xl/lead:gap-x-10 @5xl/lead:gap-x-12">
            <Side label="得失分差">{signed(done.diff, 0)}</Side>
            <Side label="勝率">{f3(summary.winPct)}</Side>
          </dl>
        </div>
      </HeroStage>
      <SeasonBoard summaries={summaries} next={next} />
    </section>
  )
}

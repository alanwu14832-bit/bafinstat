/**
 * 即時比分 plays what has just happened (2026-12-24): the recorder saves every few seconds, and what is new in a save is shown as the
 * play it was — the runners run, the score changes as they come home — before the page goes on to the next batter. `shown` is the
 * moment the page stands on: it stays where it was while a play is on, so the live text does not tell the end of it first.
 *
 * Nothing to play (another pitch, a play put right, a phone that was asleep): the page simply shows how the game stands. More than
 * three plays waiting: the same. A tab in the background never plays anything. Under reduced motion nothing moves: the board shows
 * the result at once, the new score in the light colour for three seconds.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { playsBetween, type BoardView, type Half2, type PlayScene } from '../data/boardPlay'
import { frame, plan, rest, STILL_LIT, type Frame, type Plan } from '../lib/scoreMotion'

export interface Playing { scene: PlayScene; plan: Plan; /** performance.now() at its start */ at: number }
export interface Plays { shown: BoardView; playing: Playing | null; /** reduced motion: the side that has just scored */ lit: Half2 | null; done: (p: Playing) => void }
const WAITING_MAX = 3
const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden'

/** `away`: the board is not on the screen (the reader has scrolled past it): what happens is shown at once, none of it played. */
export function usePlays(view: BoardView, still: boolean, away = false): Plays {
  const [on, setOn] = useState<{ shown: BoardView; playing: Playing | null; lit: Half2 | null }>({ shown: view, playing: null, lit: null })
  const newest = useRef(view), waiting = useRef<PlayScene[]>([]), current = useRef<Playing | null>(null)
  const next = useCallback(() => {
    const scene = waiting.current.shift()
    current.current = scene ? { scene, plan: plan(scene), at: performance.now() } : null
    setOn((o) => (current.current ? { ...o, playing: current.current } : { shown: newest.current, playing: null, lit: null }))
  }, [])
  const jump = useCallback(() => { waiting.current = []; next() }, [next])

  useEffect(() => {
    if (view === newest.current) return
    const fresh = playsBetween(newest.current, view)
    newest.current = view
    if (still || away || hidden()) {
      waiting.current = []; current.current = null
      const last = fresh.at(-1), scored = still && last && last.to.sides[last.from.half].runs > last.from.sides[last.from.half].runs
      setOn((o) => ({ shown: view, playing: null, lit: scored ? last.from.half : o.lit }))
      return
    }
    waiting.current.push(...fresh)
    if (waiting.current.length > WAITING_MAX) { jump(); return }
    if (!current.current) next()
  }, [view, still, away, next, jump])

  // (the light colour cools by itself; a board nobody looks at does not go on playing)
  useEffect(() => { if (on.lit === null) return; const id = window.setTimeout(() => setOn((o) => ({ ...o, lit: null })), STILL_LIT); return () => window.clearTimeout(id) }, [on.lit, on.shown])
  useEffect(() => { const leave = () => { if (hidden() && current.current) jump() }; document.addEventListener('visibilitychange', leave); return () => document.removeEventListener('visibilitychange', leave) }, [jump])
  // (…nor one whose reader turns 減少動態 on in the middle of a play)
  useEffect(() => { if ((away || still) && current.current) jump() }, [away, still, jump])
  const done = useCallback((p: Playing) => { if (current.current === p) next() }, [next])
  return { ...on, done }
}

/** The board's picture now: every frame of the play that is on, else how it stands. Only the part that calls this is drawn again. */
export function useFrame({ shown, playing, lit, done }: Plays, alone: boolean): Frame {
  const [now, setNow] = useState<{ of: Playing | null; t: number }>({ of: null, t: 0 })
  useEffect(() => {
    if (!playing) return
    let id = 0
    const tick = () => {
      const t = performance.now() - playing.at
      if (t >= playing.plan.end) { done(playing); return }
      setNow({ of: playing, t }); id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    // (a browser that hands out no frames: the play still ends)
    const end = window.setTimeout(() => done(playing), playing.plan.end + 1500)
    return () => { cancelAnimationFrame(id); window.clearTimeout(end) }
  }, [playing, done])
  if (playing) return frame(playing.scene, now.of === playing ? now.t : 0, playing.plan)
  return rest(shown.board, { alone, lit })
}

/** Whether a moment of the play that is on has come (the photo card rises then). */
export function useMoment(playing: Playing | null, at: number | null): boolean {
  const [past, setPast] = useState<Playing | null>(null)
  useEffect(() => {
    if (!playing || at === null) return
    const id = window.setTimeout(() => setPast(playing), Math.max(0, playing.at + at - performance.now()))
    return () => window.clearTimeout(id)
  }, [playing, at])
  return !!playing && past === playing
}

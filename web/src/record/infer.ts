/**
 * 先點擊球、網站判斷結果 (2026-12-13, the user's ask): after 擊進場內 the recorder picks where the ball went (落點, 軌跡),
 * where the batter ended up, and the runners — the result is worked out from that. What the screen cannot see is asked
 * for, never guessed: an error is the scorer's call (`error`), and so are a caught foul fly (`foul`) and a ground-rule
 * double (`groundRule`). Anything else that does not add up returns `ask` and the recorder picks the result by hand.
 */
import type { Dest } from './model'

export interface BallFacts {
  loc?: number
  traj?: string
  quality?: string
  batter?: Dest
  /** where each runner (by row) ended up; a runner left out stays where he is */
  runners?: Record<number, Dest>
  /** 失誤: the batter reached on a fielding error */
  error?: boolean
  /** 界外: the fly was caught in foul ground */
  foul?: boolean
  /** 場地二安: a ground-rule double */
  groundRule?: boolean
}
export type Inferred = { result: string; why: string } | { ask: string }

/** 落點 in the infield (the five gap codes are balls through it or between outfielders). */
const INFIELD = new Set([1, 2, 3, 4, 5, 6])
const OUTFIELD = new Set([7, 8, 9, 78, 89])
const AIR = new Set(['F', 'L', 'P'])

export function inferResult(s: { outs: number; runners: Array<{ row: number; base: number }> }, f: BallFacts): Inferred {
  if (f.error) return { result: '失誤', why: '有點「失誤」' }
  if (!f.traj) return { ask: '先點軌跡' }
  if (f.batter === undefined) return { ask: '先點打者到哪裡' }
  const dest = (row: number, base: number): Dest => f.runners?.[row] ?? (base as Dest)
  const runnerOuts = s.runners.filter((r) => dest(r.row, r.base) === 'out').length
  const scored = s.runners.some((r) => dest(r.row, r.base) === 'home')
  const moved = s.runners.some((r) => { const d = dest(r.row, r.base); return d === 'home' || (typeof d === 'number' && d > r.base) })
  const infield = f.loc !== undefined && INFIELD.has(f.loc)
  const ground = f.traj === 'G' || f.traj === 'B'

  if (f.batter === 'out') {
    if (s.outs + 1 + runnerOuts > 3) return { ask: '出局數超過 3 個：請檢查跑者去向' }
    // two outs or more on the play, the batter one of them (a triple play is a 雙殺 with three outs: data/stats isTriplePlay)
    if (runnerOuts >= 1) return { result: '雙殺', why: runnerOuts >= 2 ? '打者和兩位跑者出局（三殺）' : '打者和一位跑者出局' }
    if (ground) {
      if (f.traj === 'B' && moved && s.outs < 2) return { result: '犧觸', why: '觸擊、打者出局、跑者推進' }
      return { result: '內滾', why: '滾地球、打者出局' }
    }
    if (f.foul) return { result: '界外飛', why: '界外飛球被接殺' }
    if (scored && s.outs < 2) return { result: '犧飛', why: '飛球被接殺、跑者回本壘' }
    if (f.loc === undefined) return { ask: '先點落點' }
    if (f.traj === 'P' || infield) return { result: '內飛', why: '內野飛球被接殺' }
    if (OUTFIELD.has(f.loc)) return { result: '外飛', why: '外野飛球被接殺' }
    return { ask: '飛球落點是穿越縫隙，請自己選結果' }
  }

  if (f.foul) return { ask: '界外球打者不會上壘：請檢查打者去向' }
  if (f.batter === 'home') return { result: '全壘打', why: '打者跑回本壘' }
  if (f.batter === 3) return { result: '三安', why: '打者上三壘' }
  if (f.batter === 2) return f.groundRule ? { result: '場地二安', why: '有點「場地二安」' } : { result: '二安', why: '打者上二壘' }
  // on first
  if (f.loc === undefined) return { ask: '先點落點' }
  // an infield grounder that put a runner out instead of the batter: a fielder's choice (a runner thrown out on a ball
  // to the outfield is out on the bases, the batter keeps his hit)
  if (runnerOuts >= 1 && infield && ground) return { result: '野選', why: '內野滾地、跑者出局、打者上一壘' }
  if (infield && (ground || AIR.has(f.traj))) return { result: '內安', why: '內野安打' }
  return { result: '一安', why: OUTFIELD.has(f.loc) ? '外野安打' : '穿越內野的安打' }
}

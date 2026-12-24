/**
 * 誰決定了這一場 (2026-12-24, the approved art direction): the people of the dark block on a game's page. A win leads with its 勝投 and his
 * day, then who saved it and the best batter; where the 勝投 had lost the lead he came in to hold (救援失敗), the best batter leads. A game without a 勝投 (a loss, a tie, one still being played, a win where nobody was
 * entered) leads with the best batter, then the pitcher who went the longest. Each with figures that are his own: nothing here says
 * who did badly.
 */
import { gamePitchingLines } from './gameNotes'
import { isIntra, storedId } from './intrasquad'
import { bestBatter } from './recap'
import { pitchingLines, type BattingLine, type GameSummary, type PitchingLine } from './stats'
import type { Dataset } from './types'

export interface GameStar {
  /** 勝投, 救援, 先發, 投手, 打擊 */
  label: string; name: string; pitching: boolean
  /** four figures when he leads the block; one short line when he stands under it */
  figures: Array<{ value: string; label: string }>; line: string
}

const batter = (l: BattingLine): GameStar => ({
  label: '打擊', name: l.name, pitching: false, line: [`${l.ab} 打數 ${l.h} 安`, l.hr && `${l.hr} 轟`, l.rbi && `${l.rbi} 打點`].filter(Boolean).join('・'),
  // (his 得分 give way to a home run)
  figures: [{ value: String(l.h), label: '安打' }, ...(l.hr ? [{ value: String(l.hr), label: '全壘打' }] : []), { value: String(l.rbi), label: '打點' }, { value: String(l.r), label: '得分' }, ...(l.hr ? [] : [{ value: String(l.ab), label: '打數' }])],
})
const pitcher = (l: PitchingLine, label: string, short = false): GameStar => ({
  label, name: l.name, pitching: true, line: short && l.k ? `${l.k} 三振` : `${l.ipDisplay} 局${l.k ? ` ${l.k} 三振` : ''}`,
  figures: [{ value: l.ipDisplay, label: '局' }, { value: String(l.k), label: '三振' }, { value: String(l.bb), label: '保送' }, { value: String(l.er), label: '自責' }],
})

/** 比賽附註's 救援失敗: he came in to hold a lead and lost it. The 勝投 can still be his by the rules; it was not his game. */
export const blewSave = (g: GameSummary, ds: Dataset, name: string | undefined): boolean => !!name && gamePitchingLines(ds.pitching.filter((p) => p.gameId === g.game.id), g).some((l) => l.name === name && l.bs > 0)

/** The people of the block, the one who leads it first; empty when nobody has a number to show. */
export function gameStars(g: GameSummary, ds: Dataset): GameStar[] {
  const { id, winningPitcher, savePitcher } = g.game
  // (a 隊內賽: either side's)
  const mine = (p: { gameId: string }) => storedId(p.gameId) === id
  const best = bestBatter(ds, ds.batting.filter(mine)), arms = pitchingLines(ds.pitching.filter(mine), ds.games.filter((x) => storedId(x.id) === id))
  const bat = best && best.h + best.rbi > 0 ? [batter(best)] : []
  const win = g.result === 'W' || (g.result !== 'live' && isIntra(g.game)) ? arms.find((l) => l.name === winningPitcher) : undefined
  if (win) {
    const save = arms.find((l) => l.name === savePitcher && l !== win)
    const both = [pitcher(win, '勝投'), ...(save ? [pitcher(save, '救援', true)] : [])]
    return blewSave(g, ds, win.name) ? [...bat, ...both] : [...both, ...bat]
  }
  const long = [...arms].sort((a, b) => b.outs - a.outs || b.k - a.k)[0]
  return [...bat, ...(long && long.outs > 0 ? [pitcher(long, long.gs > 0 ? '先發' : '投手')] : [])]
}

/**
 * 總覽's open tile (2026-12-24, the user: the tile under the mouse grows): three more of his numbers under the one the tile is about.
 * Good news only, as on the tile itself: first the ones he leads the team in (data/playerPlaces), then what is better than the team's
 * own number. What the tile already says is left out, and so is a second name for it (三振 / 三振率).
 */
import { f2, f3 } from '../lib/fmt'
import type { PersonFact } from './people'
import { battingPlaces, pitchingPlaces } from './playerPlaces'
import type { BattingLine, PitchingLine } from './stats'

export interface PersonMore { label: string; value: string }
export interface PersonMoreInput { batters: BattingLine[]; team: BattingLine; pitchers: PitchingLine[]; teamPitch: PitchingLine; games: number }

/** the numbers a tile's own figure speaks for */
const SAID: Record<string, string[]> = { hot: ['avg'], k: ['k', 'kPct'], ip: ['outs'] }
/** too fine for a glance */
const NOT_HERE = new Set(['whiffPct', 'kPct', 'rispAvg', 'cswPct', 'strikePct', 'bbPct'])

export function personMore(f: PersonFact, { batters, team, pitchers, teamPitch, games }: PersonMoreInput, max = 3): PersonMore[] {
  const kind = f.id.split('-')[0], said = new Set(SAID[kind] ?? [kind])
  const out: Array<PersonMore & { key: string }> = []
  const add = (key: string, label: string, value: string) => { if (!said.has(key) && !NOT_HERE.has(key) && !out.some((x) => x.key === key)) out.push({ key, label, value }) }
  if (f.side === 'bat') {
    const me = batters.find((l) => l.name === f.player)
    for (const p of battingPlaces({ name: f.player, batters, team, games })) add(p.key, p.label, p.value)
    if (me) {
      const over = (v: number | null, t: number | null) => v !== null && t !== null && v > t
      if (over(me.avg, team.avg)) add('avg', '打擊率', f3(me.avg))
      if (over(me.ops, team.ops)) add('ops', 'OPS', f3(me.ops))
      if (me.h > 1) add('h', '安打', String(me.h))
      if (me.rbi > 1) add('rbi', '打點', String(me.rbi))
    }
  } else {
    const me = pitchers.find((l) => l.name === f.player)
    for (const p of pitchingPlaces({ name: f.player, pitchers, team: teamPitch, games })) add(p.key, p.label, p.value)
    if (me) {
      const under = (v: number | null, t: number | null) => v !== null && t !== null && v < t
      if (under(me.era, teamPitch.era)) add('era', '防禦率', f2(me.era))
      if (under(me.whip, teamPitch.whip)) add('whip', 'WHIP', f2(me.whip))
      if (me.w > 0) add('w', '勝投', String(me.w))
    }
  }
  return out.slice(0, max).map(({ label, value }) => ({ label, value }))
}

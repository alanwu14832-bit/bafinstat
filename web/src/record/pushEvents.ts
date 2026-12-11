/**
 * 比賽推播通知 (2026-12-11): what the recording page sends as the game goes on. pushNews compares the game as it was
 * last seen with now: the first save of a new game (no plate appearance yet) is 開打, a higher score is 得分 (one
 * message for the change, with the scoring play when there is one). endMessage is 終場, sent by 結束比賽.
 * Every message has a key, so the same news sent twice (two devices recording, a reload) goes out once (push_claim).
 */
import { TEAM } from '../config/team'
import { boardInning, paSentence } from '../data/broadcast'
import type { BattingPA, PitchingPA } from '../data/types'
import type { PushMessage } from '../lib/push'
import { score, type RecordState } from './model'

export interface PushSeen { id: string; us: number; opp: number; lineUs: number[]; lineOpp: number[] }

const us = () => TEAM.short || TEAM.name
const weHome = (s: RecordState) => s.game.homeAway === '主'
function sides(s: RecordState, r: { us: number; opp: number }) {
  const them = s.game.opponent || '對手'
  return weHome(s) ? { away: them, home: us(), a: r.opp, h: r.us } : { away: us(), home: them, a: r.us, h: r.opp }
}
const scoreLine = (s: RecordState, r: { us: number; opp: number }) => { const x = sides(s, r); return `${x.away} ${x.a} : ${x.h} ${x.home}` }
const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

/** the last inning whose runs grew (1-based), or the current one */
function inningOf(was: number[], now: number[], fallback: number): number {
  for (let i = now.length - 1; i >= 0; i--) if ((now[i] ?? 0) > (was[i] ?? 0)) return i + 1
  return fallback
}

export function startMessage(s: RecordState): PushMessage {
  const x = sides(s, { us: 0, opp: 0 })
  return {
    kind: 'start', key: s.game.id, title: `${x.away} vs ${x.home} 開打`,
    body: [s.game.tournament, s.game.venue].filter(Boolean).join('・'), url: '/live', tag: `start-${s.game.id}`,
  }
}

export function scoreMessage(s: RecordState, was: PushSeen | null): PushMessage {
  const r = score(s)
  const dUs = r.us - (was?.us ?? 0), dOpp = r.opp - (was?.opp ?? 0)
  const ours = dUs >= dOpp
  const inning = ours ? inningOf(was?.lineUs ?? [], r.lineUs, s.inning) : inningOf(was?.lineOpp ?? [], r.lineOpp, s.inning)
  const half = ours === weHome(s) ? 'bottom' : 'top'
  // the play that brought the runs in: the side's last plate appearance of that inning with an RBI
  const rows: Array<BattingPA | PitchingPA> = ours ? s.batting : s.pitching
  const play = [...rows].reverse().find((p) => p.inning === inning && (p.rbi ?? 0) > 0)
  const what = play ? paSentence(play, ours ? 'us' : 'opp') : ''
  const who = ours ? us() : (s.game.opponent || '對手')
  const runs = ours ? dUs : dOpp
  return {
    kind: 'score', key: `${s.game.id}:${r.us}-${r.opp}`, title: scoreLine(s, r),
    body: clip(`${boardInning(inning, half)}・${what || `${who} 得 ${runs} 分`}`, 160), url: '/live', tag: `score-${s.game.id}`,
  }
}

export function endMessage(s: RecordState): PushMessage {
  const r = score(s)
  const verdict = r.us > r.opp ? `${us()} 獲勝` : r.us < r.opp ? `${us()} 落敗` : '和局'
  return {
    kind: 'end', key: s.game.id, title: `終場 ${scoreLine(s, r)}`,
    body: [verdict, s.game.tournament].filter(Boolean).join('・'), url: `/games?game=${encodeURIComponent(s.game.id)}`, tag: `end-${s.game.id}`,
  }
}

/** What to send now, and the game as seen after it. */
export function pushNews(seen: PushSeen | null, s: RecordState): { seen: PushSeen; messages: PushMessage[] } {
  const r = score(s)
  const now: PushSeen = { id: s.game.id, us: r.us, opp: r.opp, lineUs: r.lineUs, lineOpp: r.lineOpp }
  if (s.practice || s.suspended || s.finished) return { seen: now, messages: [] }
  if (!seen || seen.id !== s.game.id) {
    // only a game that has just begun is news; a page reopened mid-game starts watching from here
    return { seen: now, messages: s.batting.length + s.pitching.length === 0 ? [startMessage(s)] : [] }
  }
  return { seen: now, messages: r.us + r.opp > seen.us + seen.opp ? [scoreMessage(s, seen)] : [] }
}

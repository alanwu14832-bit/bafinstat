import { describe, expect, it } from 'vitest'
import { currentStreak, hitStreak, playerStories, teamStories } from './stories'
import { buildHistory } from './history'
import { summarizeGame } from './stats'
import { EMPTY_DATASET, type BattingPA, type Dataset, type Game, type PitchingPA } from './types'

const bat = (gameId: string, batter: string, result: string, run = 0): BattingPA => ({ gameId, inning: 1, batter, pitches: ['IP'], result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run, rbi: 0 })
const pit = (gameId: string, pitcher: string, result: string, code?: string): PitchingPA => ({ gameId, inning: 1, pitcher, pitches: ['IP'], result, sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...(code ? { code } : {}) })
const game = (n: number, opponent = '對手'): Game => ({ id: `G2026100${n}-01`, date: `2026-10-0${n}`, tournament: '秋季聯賽', opponent, homeAway: '主', innings: 7 })

/** Games where we score `us` runs (甲 scores them) and allow `opp`; 甲 always gets a hit, 乙 never does. */
function season(results: Array<[number, number]>): Dataset {
  const games = results.map((_, i) => game(i + 1))
  const batting: BattingPA[] = []
  const pitching: PitchingPA[] = []
  results.forEach(([us, opp], i) => {
    const id = games[i].id
    batting.push(bat(id, '甲', '一安', us), bat(id, '甲', '內滾'), bat(id, '乙', '三振'), bat(id, '乙', '內滾'), bat(id, '丙', i % 2 ? '二安' : '外飛'))
    for (let k = 0; k < 9; k++) pitching.push(pit(id, '丁', '三振', ['I', 'II', 'III'][k % 3]))
    for (let k = 0; k < opp; k++) pitching.push(pit(id, '丁', '一安', 'ER'))
  })
  return { ...EMPTY_DATASET, games, batting, pitching }
}
/** `n` hits and `outs` groundouts in the first game: a teammate over 規定打席 to be ranked with */
const bats = (gameId: string, name: string, n: number, outs: number) => [...Array.from({ length: n }, () => bat(gameId, name, '一安')), ...Array.from({ length: outs }, () => bat(gameId, name, '內滾'))]
/** `outs` outs and `er` earned runs on hits: a teammate over 規定局數 */
const arm = (gameId: string, name: string, outs: number, er: number) => [...Array.from({ length: outs }, (_, k) => pit(gameId, name, '內滾', ['I', 'II', 'III'][k % 3])), ...Array.from({ length: er }, () => pit(gameId, name, '一安', 'ER'))]
const input = (ds: Dataset) => ({ dataset: ds, summaries: ds.games.map((g) => summarizeGame(ds, g)), batting: ds.batting, pitching: ds.pitching })

describe('數據故事：基本判斷', () => {
  it('counts the current streak and stops at a tie or the other result', () => {
    const ds = season([[1, 2], [3, 1], [4, 0], [2, 1]])
    expect(currentStreak(input(ds).summaries)).toEqual({ result: 'W', n: 3 })
    expect(currentStreak(input(season([[1, 1]])).summaries)).toBeNull()
  })
  it('counts games in a row with a hit, ending with the latest game', () => {
    expect(hitStreak([{ h: 1 }, { h: 0 }, { h: 2 }, { h: 1 }])).toBe(2)
    expect(hitStreak([{ h: 1 }, { h: 0 }])).toBe(0)
  })
})

describe('數據故事：全隊', () => {
  it('leads with the winning streak, then the hitting streak, one story per player', () => {
    const stories = teamStories(input(season([[3, 1], [4, 2], [5, 0], [2, 1]])))
    expect(stories[0]).toMatchObject({ id: 'streak', kicker: '連勝中', figure: '4', tone: 'good' })
    expect(stories[0].text).toBe('目前 4 連勝，最近一場 2：1 擊敗對手')
    expect(stories[1]).toMatchObject({ kicker: '連續安打', figure: '4', player: '甲', text: '甲 連續 4 場有安打' })
    const players = stories.flatMap((s) => (s.player ? [s.player] : []))
    expect(new Set(players).size).toBe(players.length)
    expect(stories.length).toBeLessThanOrEqual(4)
  })
  it('says nothing when there are no games', () => {
    expect(teamStories(input(EMPTY_DATASET))).toEqual([])
  })
  it('does not crown a leader on a tie', () => {
    const ds = season([[1, 0], [1, 0], [0, 1]])
    // 丙 bats exactly like 甲 (a hit and a groundout every game), so neither leads
    const even: Dataset = { ...ds, batting: [...ds.batting.filter((p) => p.batter !== '丙'), ...ds.games.flatMap((g) => [bat(g.id, '丙', '一安'), bat(g.id, '丙', '內滾')])] }
    const stories = teamStories(input(even), 10)
    expect(stories.find((s) => s.kicker === '打擊率領先')).toBeUndefined()
  })
})

describe('數據故事：個人', () => {
  it('describes a player through streaks and team ranks', () => {
    const base = season([[3, 1], [4, 2], [5, 0], [2, 1], [1, 3], [2, 2]])
    // (規定打席 is 2.1 × 6 games = 13: 甲 needs one more than his two a game to be ranked)
    const g = base.games[0].id
    const ds = { ...base, batting: [...base.batting, bat(g, '甲', '保送'), ...bats(g, '己', 3, 11), ...bats(g, '庚', 4, 10)] }
    const s = playerStories('甲', input(ds), 5)
    expect(s[0]).toMatchObject({ kicker: '連續安打', figure: '6' })
    // (2026-12-22: the place names the group it is in)
    expect(s.find((x) => x.id === 'avg')?.kicker).toBe('打擊率・規定打席第一')
    // the last of the three is no story
    expect(playerStories('己', input(ds), 9).some((x) => x.id === 'avg')).toBe(false)
  })
  it('nobody is first of one or two: under three at the minimum there is no place, for a player or on 總覽', () => {
    const base = season([[3, 1], [4, 2], [5, 0], [2, 1], [1, 3], [2, 2]])
    const g = base.games[0].id
    const two = { ...base, batting: [...base.batting, bat(g, '甲', '保送'), ...bats(g, '己', 3, 11)] }
    expect(playerStories('甲', input(two), 9).some((x) => /第一|最低|最佳/.test(x.kicker))).toBe(false)
    expect(playerStories('丁', input(two), 9).some((x) => x.kicker.includes('防禦率'))).toBe(false)
    expect(teamStories(input(two), 20).some((x) => /打擊率領先|OPS 領先|防禦率最佳/.test(x.kicker))).toBe(false)
  })
  it('a place no better than the team’s own number is no highlight (third of four with .167)', () => {
    const g = game(1)
    const ds = { ...EMPTY_DATASET, games: [g], batting: [...bats(g.id, '甲', 7, 7), ...bats(g.id, '乙', 6, 9), ...bats(g.id, '丙', 3, 15), ...bats(g.id, '丁', 1, 17)], pitching: arm(g.id, '戊', 9, 0) }
    const kickers = (n: string) => playerStories(n, input(ds), 20).map((x) => x.kicker)
    expect(kickers('丙').filter((x) => x.startsWith('打擊率') || x.startsWith('OPS') || x.startsWith('上壘率'))).toEqual([])
    expect(kickers('乙')).toContain('打擊率・規定打席第 2')
  })
  it('names the best qualified pitcher by ERA', () => {
    const ds = season([[3, 1], [4, 2], [5, 0]]), g = ds.games[0].id
    const s = playerStories('丁', input({ ...ds, pitching: [...ds.pitching, ...arm(g, '戊', 9, 6), ...arm(g, '己', 9, 8)] }), 9)
    expect(s.find((x) => x.id === 'era')).toMatchObject({ kicker: '防禦率・規定局數第一', text: '投 9.0 局' })
    expect(s.find((x) => x.id === 'pk')).toMatchObject({ kicker: '三振隊內最多' })
  })
  it('a pitcher gets up to three of his top-3 places (2026-12-05), and the fastest pitch among the team', () => {
    const ds = season([[3, 1], [4, 2], [5, 0]])
    const g = ds.games[0].id
    const pitching = ds.pitching.map((r, i) => (r.pitcher === '丁' && i === 0 ? { ...r, pitches: ['S', 'S', 'S'], result: '三振', speeds: [131, null, 128] } : r))
      .concat({ ...pit(g, '戊', '三振'), pitches: ['S', 'S', 'S'], speeds: [118, 120, 119] }, ...arm(g, '己', 9, 6), ...arm(g, '庚', 9, 8))
    const s = playerStories('丁', input({ ...ds, pitching }), 3)
    expect(s).toHaveLength(3)
    expect(s.every((x) => /隊內|規定局數/.test(x.kicker))).toBe(true)
    const all = playerStories('丁', input({ ...ds, pitching }), 10)
    expect(all.find((x) => x.id === 'velo')).toMatchObject({ kicker: '最快球速隊內第一', figure: '131', text: 'km/h' })
  })
})

describe('突破僵局 runners are no at bats', () => {
  it('a player whose only row in his latest game is a placed runner keeps his hitting streak', () => {
    const ds = season([[1, 0], [1, 0], [1, 0], [1, 0]])
    // 甲 hits in games 1–3; in game 4 he only ran as the tie-break runner
    const id4 = ds.games[3].id
    const batting = ds.batting.filter((p) => !(p.gameId === id4 && p.batter === '甲')).concat({ ...bat(id4, '甲', '突破僵局', 1), pitches: [], inning: 8, code: 'R' })
    const stories = teamStories(input({ ...ds, batting }), 10)
    expect(stories.find((s) => s.id === 'hit-甲')?.figure).toBe('3')
    expect(hitStreak([{ h: 1 }, { h: 1 }, { h: 1 }])).toBe(3)
  })
})

describe('連續安打：沒有打數的比賽（MLB 9.23(b)）', () => {
  it('skips a game with no at bat and no sacrifice fly, but not a lone sacrifice fly', () => {
    expect(hitStreak([{ h: 1, ab: 2 }, { h: 0, ab: 0 }, { h: 1, ab: 3 }])).toBe(2)
    expect(hitStreak([{ h: 1, ab: 2 }, { h: 0, ab: 0, sf: 1 }])).toBe(0)
    // plain {h} lists behave as before
    expect(hitStreak([{ h: 1 }, { h: 0 }, { h: 2 }, { h: 1 }])).toBe(2)
  })
})

describe('數據故事：隊史（里程碑、連續安打排名）', () => {
  // 甲 hits in all 4 games; 丙 has a 二安 in games 2 and 4
  const ds = season([[3, 1], [4, 2], [5, 0], [2, 1]])
  const all = input(ds)
  const history = buildHistory(ds)
  it('adds nothing all-time without the history', () => {
    const plain = teamStories(all, 10)
    expect(plain.some((x) => x.kicker.startsWith('里程碑'))).toBe(false)
    expect(plain.find((x) => x.id === 'hit-甲')!.text).toBe('甲 連續 4 場有安打')
  })
  it('ranks a hitting streak against everyone’s longest', () => {
    const st = teamStories({ ...all, history }, 10)
    expect(st.find((x) => x.id === 'hit-甲')!.text).toBe('甲 連續 4 場有安打，有紀錄以來隊上最長')
    // 乙 as long as his: neither is 「隊上最長」 alone (2026-12-22)
    const both = { ...ds, batting: [...ds.batting, ...ds.games.map((g) => bat(g.id, '乙', '一安'))] }
    expect(teamStories({ ...input(both), history: buildHistory(both) }, 10).find((x) => x.id.startsWith('hit-'))!.text).toMatch(/連續 4 場有安打，平隊上最長$/)
  })
  it('says nothing all-time about a streak the filter cuts short or stitches together', () => {
    // 甲 hits in games 1–5 (the team record, 5); 乙 in games 1–4 only (4, then hitless)
    const g5 = Array.from({ length: 5 }, (_, i) => ({ ...game(i + 1), tournament: i % 2 ? '盃B' : '盃A' }))
    const batting: BattingPA[] = []
    g5.forEach((g, i) => { batting.push(bat(g.id, '甲', '一安'), bat(g.id, '乙', i < 4 ? '一安' : '三振')) })
    const ds: Dataset = { ...EMPTY_DATASET, games: g5, batting, pitching: g5.map((g) => pit(g.id, '丁', '三振', 'I')) }
    const h = buildHistory(ds)
    const slice = (keep: (g: Game) => boolean) => { const ids = new Set(ds.games.filter(keep).map((g) => g.id)); const sub = { ...ds, batting: ds.batting.filter((p) => ids.has(p.gameId)) }; return { ...input(sub), summaries: ds.games.filter(keep).map((g) => summarizeGame(ds, g)), history: h } }
    // all games: his real streak, the longest
    expect(teamStories(slice(() => true), 10).find((x) => x.id === 'hit-甲')!.text).toBe('甲 連續 5 場有安打，有紀錄以來隊上最長')
    // a date filter from game 3: the slice shows 3 of his 5 — no 「第 2 長」
    expect(teamStories(slice((g) => g.date >= '2026-10-03'), 10).find((x) => x.id === 'hit-甲')!.text).toBe('甲 連續 3 場有安打')
    // 甲 hitless in the 盃B games (2, 4): a 盃A filter would stitch games 1, 3, 5 into a 「3 場」 run that never happened
    const broken = { ...ds, batting: ds.batting.map((p) => (p.batter === '甲' && ds.games.find((g) => g.id === p.gameId)!.tournament === '盃B' ? { ...p, result: '三振' } : p)) }
    const hb = buildHistory(broken)
    const ids = new Set(broken.games.filter((g) => g.tournament === '盃A').map((g) => g.id))
    const cup = { ...input({ ...broken, batting: broken.batting.filter((p) => ids.has(p.gameId)) }), summaries: broken.games.filter((g) => ids.has(g.id)).map((g) => summarizeGame(broken, g)), history: hb }
    expect(teamStories(cup, 10).find((x) => x.id === 'hit-甲')!.text).toBe('甲 連續 3 場有安打')
  })
  it('tells one milestone, only when the latest game is on screen', () => {
    // 丁 (9 K a game) passed 25 K in game 3, not the latest; 乙 hits his first home run in the latest game
    const last = ds.games[3].id
    const withHr = { ...ds, batting: [...ds.batting, bat(last, '乙', '全壘打', 1)] }
    const h = buildHistory(withHr)
    const full = input(withHr)
    const st = teamStories({ ...full, history: h }, 10)
    const ms = st.filter((x) => x.kicker.startsWith('里程碑'))
    expect(ms).toHaveLength(1)
    expect(ms[0]).toMatchObject({ kicker: '里程碑達成', player: '乙' })
    expect(ms[0].text).toContain('有紀錄以來第一支全壘打')
    // a slice without the latest game says nothing all-time
    const past = { ...full, summaries: full.summaries.slice(0, 3), batting: full.batting.filter((p) => p.gameId !== last), pitching: full.pitching.filter((p) => p.gameId !== last) }
    expect(teamStories({ ...past, history: h }, 10).some((x) => x.kicker.startsWith('里程碑'))).toBe(false)
    // the player card gets its own
    expect(playerStories('乙', { ...full, history: h }, 5).find((x) => x.kicker === '里程碑達成')?.text).toMatch(/^10\/04 對對手敲出有紀錄以來第一支全壘打$/)
  })
})

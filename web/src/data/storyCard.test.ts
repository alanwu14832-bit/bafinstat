import { describe, expect, it } from 'vitest'
import { applyPicks, PICK_MAX, batHeadline, batStats, pitStats, statLine, gameBatCard, gamePitCard, pitHeadline, seasonBatCard, seasonPitCard, storyCard, storyFileName, storyGames, storyPlayers, type StorySource } from './storyCard'
import { isIntra } from './intrasquad'
import { SEED_DATASET } from './seed'
import { battingLines, isHitResult, pitchingLines, summarizeGame } from './stats'
import { DEFAULT_PARAMS, EMPTY_DATASET, type BattingPA, type Game, type PitchingPA } from './types'
import { photoRect, panView, DEFAULT_VIEW, STORY_W } from '../lib/storyImage'

const src: StorySource = { team: '喝FIN就好BA', site: 'https://example.test/', full: SEED_DATASET, counted: SEED_DATASET, params: DEFAULT_PARAMS, season: true }
const game = SEED_DATASET.games[0]
const batRows = SEED_DATASET.batting.filter((p) => p.gameId === game.id)
const pitRows = SEED_DATASET.pitching.filter((p) => p.gameId === game.id)
const hitter = battingLines(SEED_DATASET, batRows).sort((a, b) => b.h - a.h || b.pa - a.pa)[0]
const pitcher = pitchingLines(pitRows, [game]).sort((a, b) => b.outs - a.outs)[0]

describe('限時動態: the cards', () => {
  it('單場打擊: the numbers are the box score\'s, the score is ours first, the season line is on it', () => {
    const c = gameBatCard(src, game.id, hitter.name)!
    const sum = summarizeGame(SEED_DATASET, game)
    expect(c.kind).toBe('game-bat')
    expect(c.title).toBe(`vs ${game.opponent}`)
    expect(c.result?.text).toMatch(new RegExp(`^(勝|敗|和) ${sum.runsUs}:${sum.runsOpp}$`))
    expect(c.result?.win).toBe(sum.result === 'W')
    expect(c.sub).toContain(game.date.replaceAll('-', '.'))
    expect(c.big[0]).toEqual({ label: '打數–安打', value: `${hitter.ab}-${hitter.h}` })
    expect(c.big).toHaveLength(3)
    expect(c.headline).toContain(`${hitter.ab} 打數 ${hitter.h} 安打`)
    expect(c.footer).toMatch(/打擊率 .+・\d+ 全壘打・\d+ 打點$/)
    expect(c.site).toBe('example.test')
    expect(c.number).toBe(SEED_DATASET.roster.find((p) => p.name === hitter.name)?.number || undefined)
  })
  it('單場投球: 局數／三振／失分 in large type, the 好球率 bar when pitches were recorded', () => {
    const c = gamePitCard(src, game.id, pitcher.name)!
    expect(c.big.map((b) => b.value)).toEqual([pitcher.ipDisplay, String(pitcher.k), String(pitcher.r)])
    expect(c.bar).toEqual({ strikes: pitcher.strikes, balls: pitcher.balls })
    expect(c.role).toBe(pitRows.find((p) => p.pitcher)?.pitcher === pitcher.name ? '先發投手' : '後援投手')
    expect(c.headline).toContain(`${pitcher.ipDisplay} 局 ${pitcher.k} 三振`)
    expect(c.footer).toMatch(/防禦率 .+・\d+ 勝 \d+ 敗・\d+ 三振$/)
  })
  it('no card for someone who did not play; a game kind needs its game', () => {
    expect(gameBatCard(src, game.id, '不存在的人')).toBeNull()
    expect(gamePitCard(src, game.id, '不存在的人')).toBeNull()
    expect(storyCard(src, 'game-bat', hitter.name)).toBeNull()
    expect(storyCard(src, 'game-bat', hitter.name, game.id)?.name).toBe(hitter.name)
  })
  it('本季: every counted game of the season of his newest game', () => {
    const c = seasonBatCard(src, hitter.name)!
    expect(c.title).toMatch(/累計$/)
    expect(c.big.map((b) => b.label)).toEqual(['打擊率', '全壘打', '打點'])
    expect(c.sub).toMatch(/^\d+ 場・截至 \d{4}\.\d{2}\.\d{2}$/)
    expect(seasonPitCard(src, pitcher.name)?.big.map((b) => b.label)).toEqual(['防禦率', '局數', '三振'])
  })
  it('a reader who may only see single games gets no season card and no season line', () => {
    const closed = { ...src, season: false }
    expect(seasonBatCard(closed, hitter.name)).toBeNull()
    expect(seasonPitCard(closed, pitcher.name)).toBeNull()
    expect(gameBatCard(closed, game.id, hitter.name)?.footer).toBe('')
    expect(gamePitCard(closed, game.id, pitcher.name)?.footer).toBe('')
  })
  it('the players of a game and the games of a player (newest first)', () => {
    const names = storyPlayers(SEED_DATASET, game.id)
    expect(names).toContain(hitter.name)
    expect(names).toContain(pitcher.name)
    expect(new Set(names).size).toBe(names.length)
    const g = storyGames(SEED_DATASET, hitter.name)
    expect(g.bat.map((x) => x.id)).toContain(game.id)
    expect([...g.bat].sort((a, b) => (a.date < b.date ? 1 : -1)).map((x) => x.date)).toEqual(g.bat.map((x) => x.date))
  })
  it('the sentences: 簡潔數據風', () => {
    expect(batHeadline({ ab: 4, h: 3, hr: 1, rbi: 2, r: 1, sb: 0, bb: 0, hbp: 0 })).toBe('猛打賞：4 打數 3 安打，1 全壘打、2 打點、1 得分')
    expect(batHeadline({ ab: 3, h: 1, hr: 0, rbi: 0, r: 0, sb: 0, bb: 1, hbp: 0 })).toBe('3 打數 1 安打，1 保送')
    expect(batHeadline({ ab: 0, h: 0, hr: 0, rbi: 0, r: 1, sb: 1, bb: 1, hbp: 1 })).toBe('1 得分、1 盜壘、2 四死球')
    expect(batHeadline({ ab: 2, h: 0, hr: 0, rbi: 0, r: 0, sb: 0, bb: 0, hbp: 0 })).toBe('2 打數 0 安打')
    expect(pitHeadline({ ipDisplay: '6.0', k: 8, r: 1, w: 1, l: 0, sv: 0, hld: 0 })).toBe('勝投：6.0 局 8 三振，失 1 分')
    expect(pitHeadline({ ipDisplay: '1.0', k: 2, r: 0, w: 0, l: 0, sv: 1, hld: 0 })).toBe('救援成功：1.0 局 2 三振，無失分')
    expect(pitHeadline({ ipDisplay: '2.1', k: 1, r: 3, w: 0, l: 1, sv: 0, hld: 0 })).toBe('2.1 局 1 三振，失 3 分')
  })
  it('the file name carries the player and the day', () => {
    const c = gameBatCard(src, game.id, hitter.name)!
    expect(storyFileName(c, game.date)).toBe(`限動_${hitter.name}_${game.date}.png`)
  })
})

describe('限時動態: the photo always covers its frame', () => {
  it('a wide photo fills the height and can be moved sideways only; zoom lets it move both ways', () => {
    const r = photoRect(1600, 1200, DEFAULT_VIEW)
    expect(r.h).toBeCloseTo(1040)
    expect(r.w).toBeGreaterThan(STORY_W)
    expect(r.x).toBeLessThanOrEqual(0); expect(r.x + r.w).toBeGreaterThanOrEqual(STORY_W)
    const moved = panView(DEFAULT_VIEW, 100000, 100000, 1600, 1200)          // dragged far right / down: stops at the edge
    expect(moved.fx).toBe(0); expect(moved.fy).toBe(DEFAULT_VIEW.fy)
    const zoomed = panView({ ...DEFAULT_VIEW, zoom: 2 }, 0, -100000, 1600, 1200)
    expect(zoomed.fy).toBe(1)
    const z = photoRect(1600, 1200, { fx: 1, fy: 1, zoom: 2 })
    expect(z.x + z.w).toBeCloseTo(STORY_W); expect(z.y + z.h).toBeCloseTo(1040)
  })
  it('a tall photo fills the width', () => {
    const r = photoRect(900, 1600, { fx: 0.5, fy: 0, zoom: 1 })
    expect(r.w).toBeCloseTo(STORY_W); expect(r.y).toBeCloseTo(0); expect(r.h).toBeGreaterThan(1040)
  })
})

describe('海報模板的數據行', () => {
  const zero = { ab: 0, h: 0, hr: 0, rbi: 0, r: 0, sb: 0, bb: 0, hbp: 0, h2: 0, h3: 0 }
  it('a game at bat: 安打-打數, then what happened, at most four more', () => {
    expect(statLine(batStats({ ...zero, ab: 1, h: 1, bb: 1, sb: 4, r: 2 }))).toBe('1-1 1BB 4SB 2R')
    expect(statLine(batStats({ ...zero, ab: 4, h: 2, hr: 1, rbi: 3, r: 1, sb: 1, bb: 1, h2: 1 }))).toBe('2-4 1HR 2B 3RBI 1BB')
    expect(statLine(batStats({ ...zero, ab: 3, h: 2, h2: 2 }))).toBe('2-3 2×2B')
    expect(batStats({ ...zero, ab: 3 })).toEqual([{ label: 'H-AB', value: '0-3' }])
  })
  it('pitching keeps all four, a 0 included', () => {
    const s = pitStats({ ipDisplay: '3.2', k: 3, bb: 0, r: 0 })
    expect(s.map((x) => x.label)).toEqual(['IP', 'K', 'BB', 'R'])
    expect(statLine(s)).toBe('3.2 IP  3 K  0 BB  0 R')
  })
  it('every card carries its stat line', () => {
    const src: StorySource = { team: 'T', site: 'https://x.app', full: SEED_DATASET, counted: SEED_DATASET, params: DEFAULT_PARAMS, season: true }
    const g = SEED_DATASET.games[0]
    const name = storyPlayers(SEED_DATASET, g.id)[0]
    const c = gameBatCard(src, g.id, name)!
    expect(c.stats[0].label).toBe('H-AB')
    expect(c.statLine).toBe(statLine(c.stats))
  })
})

describe('限時動態: the reader picks the numbers (2026-12-09)', () => {
  it('every card offers a pool, and by default shows the site\'s numbers', () => {
    for (const c of [gameBatCard(src, game.id, hitter.name)!, gamePitCard(src, game.id, pitcher.name)!, seasonBatCard(src, hitter.name)!, seasonPitCard(src, pitcher.name)!]) {
      expect(c.pool.length).toBeGreaterThan(c.big.length + c.small.length - 1)
      expect(c.picks.map((k) => c.pool.find((p) => p.key === k)!.label)).toEqual([...c.big, ...c.small].map((b) => b.label))
      expect(applyPicks(c, null)).toBe(c)
      expect(applyPicks(c, ['nope'])).toBe(c)
    }
  })
  it('the picks in order: three in large type, the rest under them, at most seven', () => {
    const c = gameBatCard(src, game.id, hitter.name)!
    const p = applyPicks(c, ['rbi', 'hab', 'bb', 'tb'])
    expect(p.big.map((b) => b.label)).toEqual(['打點', '打數–安打', '保送'])
    expect(p.small).toEqual([{ label: '壘打數', value: String(hitter.tb) }])
    expect(p.picks).toEqual(['rbi', 'hab', 'bb', 'tb'])
    expect(applyPicks(c, c.pool.map((x) => x.key)).picks).toHaveLength(PICK_MAX)
    expect(applyPicks(c, ['hr', 'hr', 'missing', 'r']).picks).toEqual(['hr', 'r'])
  })
  it('the poster numbers follow the picks: 安打-打數 first, a game\'s 0 left out', () => {
    const c = gameBatCard(src, game.id, hitter.name)!
    const p = applyPicks(c, ['rbi', 'hab'])
    expect(p.stats[0]).toEqual({ label: 'H-AB', value: `${hitter.h}-${hitter.ab}` })
    expect(p.stats.every((x) => x.label === 'H-AB' || x.value !== '0')).toBe(true)
    expect(p.statLine.startsWith(`${hitter.h}-${hitter.ab}`)).toBe(true)
    const s = applyPicks(seasonPitCard(src, pitcher.name)!, ['k', 'whip'])
    expect(s.stats.map((x) => x.label)).toEqual(['K', 'WHIP'])
    expect(s.statLine).toBe(`${s.stats[0].value} K  ${s.stats[1].value} WHIP`)
  })
})

describe('限時動態第二批 (2026-12-09): 里程碑, 全隊總結, 數據圖形', () => {
  it('the marks worth a card: 1, 10, 25, 50, 75, 100 hits, then every 50; home runs 1, 5, 10, then every 5', async () => {
    const { markPassed, milestoneLabel } = await import('./storyCard')
    expect(markPassed('h', 0, 1)).toBe(1); expect(markPassed('h', 9, 12)).toBe(10); expect(markPassed('h', 2, 5)).toBe(0)
    expect(markPassed('h', 99, 101)).toBe(100); expect(markPassed('h', 100, 151)).toBe(150); expect(markPassed('h', 140, 149)).toBe(0)
    expect(markPassed('hr', 9, 11)).toBe(10); expect(markPassed('hr', 10, 15)).toBe(15); expect(markPassed('sb', 29, 41)).toBe(40)
    expect(milestoneLabel('h', 1)).toBe('有紀錄以來第一支安打'); expect(milestoneLabel('h', 100)).toBe('有紀錄以來第 100 支安打'); expect(milestoneLabel('w', 1)).toBe('有紀錄以來第一勝')
  })
  it('a player\'s milestones, newest first, and the card that leads with one', async () => {
    const { milestones, milestoneCard } = await import('./storyCard')
    const who = SEED_DATASET.roster.map((p) => p.name).find((n) => milestones(src, n).length > 1)!
    const ms = milestones(src, who)
    expect(ms.length).toBeGreaterThan(1)
    expect(ms[0].date >= ms[ms.length - 1].date).toBe(true)
    expect(ms.every((m) => m.label.startsWith('有紀錄以來'))).toBe(true)
    const c = milestoneCard(src, ms[0].key, who)!
    expect(c.kind).toBe('milestone')
    expect(c.role).toBe(ms[0].label)
    expect(c.big[0].label).toMatch(/^累計/)
    expect(Number(c.big[0].value)).toBeGreaterThanOrEqual(ms[0].n)
    expect(c.headline.startsWith(ms[0].label)).toBe(true)
    expect(c.picks[0]).toBe('ms')
    expect(milestoneCard(src, 'nope|h|1', who)).toBeNull()
  })
  it('the 50th game counts the games he only pitched in, on the card as in the milestone', async () => {
    const { milestones, milestoneCard } = await import('./storyCard')
    // 50 games: he bats in all but every tenth, in those he pitches only — the 50th is one of them, or (shifted) is not
    for (const only of [(i: number) => i % 10 === 9, (i: number) => i % 10 === 0]) {
      const games: Game[] = Array.from({ length: 50 }, (_, i) => ({ id: `G${String(i).padStart(3, '0')}`, date: new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10), tournament: '聯賽', opponent: '對手', homeAway: '主', innings: 7 }))
      const batting = games.filter((_, i) => !only(i)).map((g): BattingPA => ({ gameId: g.id, inning: 1, batter: '甲', pitches: ['IP'], result: '內滾', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0 }))
      const pitching = games.filter((_, i) => only(i)).map((g): PitchingPA => ({ gameId: g.id, inning: 1, pitcher: '甲', pitches: ['IP'], result: '內滾', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, code: 'I' }))
      const full = { ...EMPTY_DATASET, roster: [{ name: '甲' }], games, batting, pitching }
      const own: StorySource = { ...src, full, counted: full }
      const m = milestones(own, '甲').find((x) => x.what === 'g')!
      expect(m).toMatchObject({ n: 50, total: 50, games: 50, gameId: 'G049' })
      expect(milestoneCard(own, m.key, '甲')!.big[0]).toEqual({ label: '累計出賽', value: '50' })
    }
  })
  it('累計 is the total after that game, not the mark it passed (the 10th hit on a day that ended at 11)', async () => {
    const { milestones, milestoneCard } = await import('./storyCard')
    let passed = 0
    for (const { name } of SEED_DATASET.roster) for (const m of milestones(src, name)) {
      const c = milestoneCard(src, m.key, name)
      if (!c || !['h', 'rbi', 'k'].includes(m.what)) continue
      const upTo = new Set(SEED_DATASET.games.filter((g) => !isIntra(g) && (g.date < m.date || (g.date === m.date && g.id <= m.gameId))).map((g) => g.id))
      const mine = SEED_DATASET.batting.filter((p) => p.batter === name && upTo.has(p.gameId)), faced = SEED_DATASET.pitching.filter((p) => p.pitcher === name && upTo.has(p.gameId))
      const total = m.what === 'h' ? mine.filter((p) => isHitResult(p.result)).length : m.what === 'rbi' ? mine.reduce((a, p) => a + (p.rbi ?? 0), 0) : faced.filter((p) => ['三振', '不死三振'].includes(p.result)).length
      expect([name, m.label, c.big[0].value]).toEqual([name, m.label, String(total)])
      expect(c.backdrop).toBe(String(m.n))
      if (total > m.n) passed++
    }
    expect(passed).toBeGreaterThan(0)
  })
  it('全隊總結: the score, hits, who won and who hit best, and the line score with us marked', async () => {
    const { teamCard } = await import('./storyCard')
    const c = teamCard(src, game.id)!
    const sum = summarizeGame(SEED_DATASET, game)
    expect(c.kind).toBe('team')
    expect(c.big[0]).toEqual({ label: '得分', value: String(sum.runsUs) })
    expect(c.big[1]).toEqual({ label: '安打', value: String(sum.hitsUs) })
    const line = c.charts!.line!
    const us = line.away.us ? line.away : line.home
    expect(us.r).toBe(sum.runsUs)
    expect(us.runs.filter((v): v is number => v !== null).reduce((a, b) => a + b, 0)).toBe(sum.runsUs)
    expect(c.pool.some((p) => p.key === 'star')).toBe(true)
    expect(teamCard(src, 'no-such-game')).toBeNull()
  })
  it('the charts come with the cards: a chip per plate appearance, the field, the pitches each inning', async () => {
    const { graphicsFor } = await import('../lib/storyGraphics')
    const b = gameBatCard(src, game.id, hitter.name)!
    expect(b.charts!.pa).toHaveLength(hitter.pa)
    expect(b.charts!.pa!.filter((p) => p.tone === 'hit' || p.tone === 'hr')).toHaveLength(hitter.h)
    expect(graphicsFor(b).map((g) => g.name)).toEqual(expect.arrayContaining(['pa', 'linescore']))
    const p = gamePitCard(src, game.id, pitcher.name)!
    if (p.charts?.innings) expect(p.charts.innings.reduce((a, x) => a + x.pitches, 0)).toBe(pitcher.pc)
    expect(graphicsFor(p).map((g) => g.name)).toContain('linescore')
    expect(graphicsFor(null)).toEqual([])
  })
})

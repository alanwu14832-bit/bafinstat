import { describe, expect, it } from 'vitest'
import { availableGroups, countGrid, normBases, paContexts, splitTable } from './splits'
import { lineFor, teamBatting, teamPitching } from './stats'
import { SEED_DATASET } from './seed'
import { countTrail } from './counts'
import { isPA, type BattingPA, type Dataset, type PitchingPA } from './types'

const ds = SEED_DATASET
const opts = { roster: ds.roster, innings: 7 }
const bat = (p: Partial<BattingPA>): BattingPA => ({ gameId: 'G1', inning: 1, batter: '甲', pitches: ['IP'], result: '內滾', sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0, ...p })
const pit = (p: Partial<PitchingPA>): PitchingPA => ({ gameId: 'G1', inning: 1, pitcher: 'A', pitches: ['IP'], result: '內滾', sba: 0, cs: 0, wp: 0, pb: 0, pk: 0, ...p })
const only = (b: BattingPA[] = [], p: PitchingPA[] = []): Dataset => ({ roster: [], games: [], batting: b, pitching: p, fielding: [] })
const pa = (t: { rows: Array<{ key: string; line: { pa: number } }> }, key: string) => t.rows.find((r) => r.key === key)?.line.pa

describe('情境拆分 on the sample games', () => {
  const ctx = paContexts(ds, 'bat')
  const rows = ds.batting
  const withPitches = rows.filter((p) => isPA(p) && p.pitches.length > 0).length
  it('the 12 counts split every plate appearance with pitches, once', () => {
    expect(withPitches).toBe(64)
    expect(countGrid(rows, ctx, 'bat', 'final', ds.roster).reduce((a, c) => a + c.line.pa, 0)).toBe(64)
    expect(countGrid(rows, ctx, 'bat', 'passed', ds.roster).find((c) => c.key === '0-0')!.line.pa).toBe(64)
    const t = splitTable(rows, ctx, 'bat', 'count', opts)
    expect(['ahead', 'even', 'behind', 'full'].reduce((a, k) => a + pa(t, k)!, 0)).toBe(64)
    expect(pa(t, 'two-strike')! + pa(t, 'pre-two')!).toBe(64)
    expect(t.rows[0]).toMatchObject({ key: 'all', label: '全部' })
  })
  it('outs split the plate appearances with 出局(前); without 壘上(前) the base rows are empty and counted as missing', () => {
    const t = splitTable(rows, ctx, 'bat', 'situation', opts)
    expect(pa(t, 'out-0')! + pa(t, 'out-1')! + pa(t, 'out-2')!).toBe(rows.filter((p) => isPA(p) && typeof p.outsBefore === 'number').length)
    for (const k of ['empty', 'on', 'first', 'risp', 'loaded', 'risp-2']) expect(pa(t, k), k).toBe(0)
    expect(t.missing).toBe(64)
    expect(t.missingBases).toBe(64)
  })
  it('every split row is the batting line of the same plate appearances', () => {
    const t = splitTable(rows, ctx, 'bat', 'count', opts)
    const two = rows.filter((p) => ctx.get(p)?.trail.final?.endsWith('-2'))
    const want = teamBatting(ds, two)
    const got = t.rows.find((r) => r.key === 'two-strike')!.line
    expect([got.pa, got.h, got.avg, got.obp]).toEqual([want.pa, want.h, want.avg, want.obp])
    expect(got).toEqual(lineFor('兩好球之後', two, ds.roster))
  })
  it('a pitcher\'s 「全部」 is what the batters he faced did: PA = BF, H = H, SO = K', () => {
    const pctx = paContexts(ds, 'pit')
    const all = splitTable(ds.pitching, pctx, 'pit', 'nth', opts).rows[0].line
    const tp = teamPitching(ds.pitching, undefined, ds.games)
    expect([all.pa, all.h, all.so]).toEqual([tp.bf, tp.h, tp.k])
  })
})

describe('第幾輪 and 本場第幾打席', () => {
  it('times through the order counts the opponent slots each pitcher has faced in the game', () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 2, 3].map((o) => pit({ pitcher: 'A', oppOrder: o }))
    const b = [4, 5, 6, 7, 8, 9, 1, 2, 3, 4].map((o) => pit({ pitcher: 'B', oppOrder: o }))
    const ctx = paContexts(only([], [...a, ...b]), 'pit')
    expect(a.map((p) => ctx.get(p)!.nth)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2])
    expect(b.map((p) => ctx.get(p)!.nth)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 2])
    const t = splitTable([...a, ...b], ctx, 'pit', 'nth', opts)
    expect([pa(t, 'tto-1'), pa(t, 'tto-2'), pa(t, 'tto-3')]).toEqual([18, 4, 0])
    // without 對方棒次: every 9 batters is a time through
    const plain = Array.from({ length: 10 }, () => pit({ gameId: 'G2' }))
    const c2 = paContexts(only([], plain), 'pit')
    expect(c2.get(plain[8])!.nth).toBe(1)
    expect(c2.get(plain[9])!.nth).toBe(2)
  })
  it('his n-th plate appearance is counted over the whole game, whatever the position filter', () => {
    const rows = [bat({ pos: 'LF' }), bat({ batter: '乙', pos: 'C' }), bat({ pos: 'LF', inning: 3 }), bat({ result: '', pitches: [], inning: 4 }), bat({ pos: '1B', inning: 5 })]
    const ctx = paContexts(only(rows), 'bat')
    const filtered = rows.filter((p) => p.pos === '1B')
    expect(ctx.get(filtered[0])!.nth).toBe(3)
    expect(pa(splitTable(filtered, ctx, 'bat', 'nth', opts), 'nth-3')).toBe(1)
  })
})

describe('局數, 壘上, 領先／落後, 對左右投, 突破僵局', () => {
  it('the inning after the regulation ones is 延長賽 (7 innings here, 9 on the varsity)', () => {
    const rows = [bat({ inning: 7 }), bat({ inning: 8 })]
    const ctx = paContexts(only(rows), 'bat')
    const seven = splitTable(rows, ctx, 'bat', 'inning', { roster: [], innings: 7 })
    expect([pa(seven, 'inn-7'), pa(seven, 'extra'), pa(seven, 'inn-8')]).toEqual([1, 1, undefined])
    const nine = splitTable(rows, ctx, 'bat', 'inning', { roster: [], innings: 9 })
    // innings (and batting slots) nobody batted in are left out
    expect(nine.rows.map((r) => r.key)).toEqual(['all', 'inn-7', 'inn-8'])
    // ...while the other tabs keep their empty rows (shown as —)
    expect(splitTable(rows, ctx, 'bat', 'nth', opts).rows.map((r) => r.line.pa)).toEqual([2, 1, 1, 0, 0])
  })
  it('normBases', () => {
    expect([normBases('無'), normBases('0'), normBases('31'), normBases('1'), normBases('123'), normBases(undefined), normBases('')]).toEqual(['', '', '13', '1', '123', undefined, undefined])
    const rows = [bat({ basesBefore: '31', outsBefore: 2 }), bat({ basesBefore: '無', outsBefore: 0 }), bat({})]
    const t = splitTable(rows, paContexts(only(rows), 'bat'), 'bat', 'situation', opts)
    expect([pa(t, 'risp'), pa(t, 'risp-2'), pa(t, 'empty'), pa(t, 'on'), t.missing]).toEqual([1, 1, 1, 1, 1])
  })
  it('a plate appearance ending 0-2 is 落後 for the batter and 領先 for the pitcher', () => {
    expect(countTrail(['SS', 'SS', 'IP']).final).toBe('0-2')
    const b = [bat({ pitches: ['SS', 'SS', 'IP'] })]
    const p = [pit({ pitches: ['SS', 'SS', 'IP'] })]
    const tb = splitTable(b, paContexts(only(b), 'bat'), 'bat', 'count', opts)
    const tp = splitTable(p, paContexts(only([], p), 'pit'), 'pit', 'count', opts)
    expect([pa(tb, 'behind'), pa(tb, 'ahead')]).toEqual([1, 0])
    expect([pa(tp, 'ahead'), pa(tp, 'behind')]).toEqual([1, 0])
  })
  it('對左右投 shows only once some plate appearance has the opponent pitcher\'s hand', () => {
    const rows = [bat({}), bat({ inning: 2 })]
    expect(availableGroups('bat', only(rows), paContexts(only(rows), 'bat'))).not.toContain('hand')
    const withHand = [bat({ oppHand: 'L' }), bat({ inning: 2 })]
    const ctx = paContexts(only(withHand), 'bat')
    expect(availableGroups('bat', only(withHand), ctx)).toContain('hand')
    expect(availableGroups('pit', only(withHand), ctx)).not.toContain('hand')
    const t = splitTable(withHand, ctx, 'bat', 'hand', opts)
    expect([pa(t, 'vs-L'), pa(t, 'vs-R'), t.missing]).toEqual([1, 0, 1])
    expect(t.rows.map((r) => [r.label, r.line.pa])).toEqual([['有記左右投', 1], ['對左投', 1], ['對右投', 0], ['沒記左右投', 1]])
    // every hand recorded: 「全部」, and no row of the others
    const every = [bat({ oppHand: 'L' }), bat({ oppHand: 'R', inning: 2 })]
    expect(splitTable(every, paContexts(only(every), 'bat'), 'bat', 'hand', opts).rows.map((r) => r.label)).toEqual(['全部', '對左投', '對右投'])
  })
  it('a 突破僵局 runner is in no split', () => {
    const rows = [bat({ result: '突破僵局', pitches: [], inning: 8, order: 3 }), bat({ inning: 8, order: 4 })]
    const ctx = paContexts(only(rows), 'bat')
    expect(ctx.get(rows[0])).toBeUndefined()
    for (const g of ['count', 'inning', 'order', 'nth'] as const) expect(splitTable(rows, ctx, 'bat', g, opts).rows[0].line.pa, g).toBe(1)
    expect(splitTable(rows, ctx, 'bat', 'order', opts).rows.map((r) => r.key)).toEqual(['all', 'slot-4'])
  })
})

describe('左右打 (batch 18)', () => {
  it('our pitchers: 對左打／對右打 once some plate appearance has the batter\'s side; 不知道 is left out', () => {
    const rows = [pit({ oppBats: 'L', result: '一安' }), pit({ oppBats: 'L', result: '三振', pitches: ['S', 'S', 'S'] }), pit({ oppBats: 'R', result: '保送', pitches: ['B', 'B', 'B', 'B'] }), pit({})]
    const ctx = paContexts(only([], rows), 'pit')
    expect(availableGroups('pit', only([], rows), ctx)).toContain('bats')
    expect(availableGroups('pit', only([], [pit({})]), paContexts(only([], [pit({})]), 'pit'))).not.toContain('bats')
    const t = splitTable(rows, ctx, 'pit', 'bats', opts)
    // (the first row says it counts the recorded ones only; the rest has its own row, so the two add up to all of them)
    expect(t.rows.map((r) => [r.label, r.line.pa])).toEqual([['有記左右打', 3], ['對左打', 2], ['對右打', 1], ['沒記左右打', 1]])
    const L = t.rows[1].line, R = t.rows[2].line
    expect([L.pa, L.ab, L.h, L.avg, L.so]).toEqual([2, 2, 1, 0.5, 1])
    expect([R.pa, R.bb, R.obp]).toEqual([1, 1, 1])
    expect(L.kPct).toBeCloseTo(0.5)
    expect(t.missing).toBe(1)
    // the same as the batting line of those rows (AVG/OBP/SLG/OPS against, K%, BB%)
    expect(L).toMatchObject({ ops: lineFor('x', [asBat(rows[0]), asBat(rows[1])], []).ops })
  })
  it('our batters: 左打者／右打者 by the 球員名單, 未填 listed by name, and 左右打 × 對左右投 (a switch hitter stands opposite the pitcher)', () => {
    const roster = [{ name: '甲', bats: 'L' as const }, { name: '乙', bats: 'R' as const }, { name: '丙', bats: 'S' as const }, { name: '丁' }]
    const rows = [bat({ batter: '甲', oppHand: 'L', result: '一安' }), bat({ batter: '甲', oppHand: 'R' }), bat({ batter: '乙', oppHand: 'L' }), bat({ batter: '乙' }), bat({ batter: '丙', oppHand: 'L', result: '二安' }), bat({ batter: '丙', oppHand: 'R' }), bat({ batter: '丁', oppHand: 'R' })]
    const d = { ...only(rows), roster }
    const ctx = paContexts(d, 'bat')
    expect(availableGroups('bat', d, ctx)).toContain('bats')
    const t = splitTable(rows, ctx, 'bat', 'bats', { roster, innings: 7 })
    const pas = Object.fromEntries(t.rows.map((r) => [r.label, r.line.pa]))
    expect(pas).toEqual({ 全部: 7, 左打者: 2, 右打者: 2, 左右開弓: 2, 未填: 1, '左打者・對左投': 1, '左打者・對右投': 2, '右打者・對左投': 2, '右打者・對右投': 0 })
    expect(t.noBats).toEqual(['丁'])
    // nobody switch-hitting or 未填: those rows are left out
    const only2 = splitTable(rows.slice(0, 4), ctx, 'bat', 'bats', { roster, innings: 7 })
    expect(only2.rows.map((r) => r.key)).toEqual(['all', 'bats-L', 'bats-R', 'L-vs-L', 'L-vs-R', 'R-vs-L', 'R-vs-R'])
    expect(only2.noBats).toBeUndefined()
  })
})
const asBat = (p: PitchingPA): BattingPA => ({ gameId: p.gameId, inning: p.inning, batter: '對手', pitches: p.pitches, result: p.result, sb: 0, cs: 0, advOnError: 0, outOnBase: 0, run: 0, rbi: 0 })

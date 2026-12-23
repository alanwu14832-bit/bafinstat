/** 復原 right after 送出 brings the plate appearance's confirm panel back filled in; 改結果 keeps the 落點 and 軌跡. */
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { RecordPage } from '../pages/Record'
import { PRACTICE_KEY, readDraft, writeDraft } from '../record/draft'
import { addPitch, newGame, type RecordState } from '../record/model'
import { answered } from './answered'

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const lineup = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬'].map((name, i) => ({ name, pos: ['P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'][i] }))
const game = { id: 'PRACTICE-20261019', date: '2026-10-19', tournament: '練習', opponent: '練習對手', homeAway: '客' as const, innings: 7 }
const start = (s: RecordState) => { writeDraft({ ...answered(s), practice: true }, PRACTICE_KEY); render(<MemoryRouter initialEntries={['/record?practice=1']}><RecordPage /></MemoryRouter>) }
Element.prototype.scrollIntoView ??= () => {}
afterEach(() => { cleanup(); writeDraft(null, PRACTICE_KEY) })

describe('復原 after 送出', () => {
  it('the confirm panel comes back with the result, 落點 and 軌跡', async () => {
    start(addPitch(newGame(game, lineup, '甲'), 'IP'))
    fireEvent.click(screen.getByRole('button', { name: '一安' }))
    fireEvent.click(within(screen.getByRole('group', { name: '落點' })).getAllByRole('button', { name: /^8 CF/ })[0])
    fireEvent.click(within(screen.getByRole('group', { name: '軌跡' })).getByRole('button', { name: '平飛 L' }))
    fireEvent.click(screen.getByRole('button', { name: /^送出/ }))
    await wait(30)
    expect(readDraft(PRACTICE_KEY)!.batting).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '復原' }))
    await wait(30)
    expect(readDraft(PRACTICE_KEY)!.batting).toHaveLength(0)
    expect(screen.getByRole('button', { name: /^送出/ })).toBeTruthy()
    expect(within(screen.getByRole('group', { name: '軌跡' })).getByRole('button', { name: '平飛 L' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('once more takes the pitch back, and the result with it', async () => {
    start(newGame(game, lineup, '甲'))
    const ball = () => screen.getByRole('button', { name: /^壞球/ })
    for (let i = 0; i < 4; i++) { fireEvent.click(ball()); await wait(10) }
    fireEvent.click(screen.getByRole('button', { name: /^送出/ }))
    await wait(30)
    const undo = () => fireEvent.click(screen.getByRole('button', { name: '復原上一步' }))
    undo(); await wait(30)
    expect(readDraft(PRACTICE_KEY)!.pitches).toHaveLength(4)
    expect(screen.getByRole('button', { name: /^送出/ })).toBeTruthy()
    undo(); await wait(30)
    expect(readDraft(PRACTICE_KEY)!.pitches).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /^送出/ })).toBeNull()
    expect(ball()).toBeEnabled()
  })

  it('and after a third out: back in that half-inning, with the strikeout filled in', async () => {
    const two = { ...newGame(game, lineup, '甲'), outs: 2 }
    start(two)
    for (let i = 0; i < 3; i++) { fireEvent.click(screen.getByRole('button', { name: /^揮空/ })); await wait(10) }
    fireEvent.click(screen.getByRole('button', { name: /^送出/ }))
    await wait(30)
    expect(readDraft(PRACTICE_KEY)).toMatchObject({ half: 'bottom', outs: 0 })
    fireEvent.click(screen.getByRole('button', { name: '復原上一步' })); await wait(30)
    expect(readDraft(PRACTICE_KEY)).toMatchObject({ half: 'top', outs: 2 })
    fireEvent.click(screen.getByRole('button', { name: /^送出/ })); await wait(30)
    expect(readDraft(PRACTICE_KEY)!.batting.map((p) => p.result)).toEqual(['三振'])
    expect(readDraft(PRACTICE_KEY)).toMatchObject({ half: 'bottom', outs: 0 })
  })
})

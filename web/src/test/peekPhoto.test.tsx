/**
 * 球員快看 with 球員卡照片 (2026-12-17, the user: 「背景如果該球員有上傳圖片幫我直接用他的圖片」): a player who has photos gets them
 * as the summary's head — the background photo, the cut-out player — with the words set light. Since 2026-12-24 the head is the
 * 球員 page's opening, small: dark for everyone (so its words need no class of their own), his number where there is no photo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DEFAULT_LOOK, type PlayerPhoto } from '../data/playerPhotos'

const photos = new Map<string, PlayerPhoto>()
vi.mock('../hooks/usePlayerPhotos', () => ({ usePlayerPhotos: () => ({ rows: new Map(), photos, missing: false, loaded: true }), refreshPlayerPhotos: async () => {}, resetPlayerPhotos: () => {} }))

const { BattingPage } = await import('../pages/Batting')
const { useDataStore } = await import('../store/data')
const { useUiStore } = await import('../store/ui')
const { SEED_DATASET } = await import('../data/seed')
const { DEFAULT_FILTERS } = await import('../data/types')

beforeEach(() => {
  useDataStore.setState({ base: SEED_DATASET, demo: true, filters: DEFAULT_FILTERS })
  useUiStore.setState({ peek: null })
  photos.clear()
})
afterEach(() => cleanup())

describe('球員快看: the head', () => {
  it('his photos are the background where he has them', () => {
    render(<MemoryRouter initialEntries={['/batting']}><BattingPage /></MemoryRouter>)
    const rows = document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')
    const withPhoto = rows[0].dataset.rowKey!, without = rows[1].dataset.rowKey!
    photos.set(withPhoto, { bg: 'https://example.test/bg.webp', fg: 'https://example.test/fg.png', look: { ...DEFAULT_LOOK, bg: { ...DEFAULT_LOOK.bg, x: 30, y: 60 } } })
    fireEvent.click(rows[0])
    let head = within(screen.getByRole('dialog')).getByRole('banner')
    expect(head).toHaveAttribute('data-photo')
    expect(head).toHaveAttribute('data-board')
    expect(head.querySelector('[data-stage="front"]')).toHaveAttribute('aria-hidden')
    const imgs = [...head.querySelectorAll('img')]
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['https://example.test/bg.webp', 'https://example.test/fg.png'])
    // the background sits where the admin placed it on his card
    expect(imgs[0].style.objectPosition).toBe('30% 60%')
    // decorative: the name is the heading, the pictures say nothing to a screen reader
    expect(imgs.every((i) => i.getAttribute('alt') === '')).toBe(true)
    expect(within(head).getByRole('heading', { name: withPhoto })).toBeInTheDocument()
    // the next player has none: his number
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: `下一位：${without}` }))
    head = within(screen.getByRole('dialog')).getByRole('banner')
    expect(head).not.toHaveAttribute('data-photo')
    expect(head.querySelectorAll('img')).toHaveLength(0)
    expect(head.querySelector('[data-stage="number"]')).toBeInTheDocument()
  })
  it('the fuller summary: 看點, 近 N 場, 隊內百分位, 落點 and 累計, with the way on kept at the foot', () => {
    render(<MemoryRouter initialEntries={['/batting']}><BattingPage /></MemoryRouter>)
    fireEvent.click(document.querySelectorAll<HTMLElement>('#stats tr[data-row-key]')[0])
    const dialog = within(screen.getByRole('dialog'))
    for (const h of [/^近 \d 場$/, '隊內百分位', '落點', '累計']) expect(dialog.getByRole('heading', { name: h })).toBeInTheDocument()
    expect(dialog.getByRole('img', { name: /的擊球落點/ })).toBeInTheDocument()
    expect(dialog.getAllByLabelText(/^PR \d+，/).length).toBeGreaterThan(0)
    expect(dialog.getByRole('link', { name: '看完整球員頁' }).closest('.sticky')).not.toBeNull()
  })
})

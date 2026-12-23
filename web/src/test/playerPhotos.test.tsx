/** 球員卡照片 (2026-12-05): the 球員 card shows a player's photos to everyone; only 管理者 get the 照片 button and dialog. */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { cleanLook, DEFAULT_LOOK, photoPath } from '../data/playerPhotos'
import { featherAlpha } from '../lib/cutoutMath'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'

const star = SEED_DATASET.roster[2].name
let rows: { player: string; bg: string | null; fg: string | null; look: unknown; updated_at: string }[] | null = []
const saveRow = vi.fn(async (_row: unknown) => {})
const removeFiles = vi.fn(async (_paths: string[]) => {})
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchPlayerPhotos: vi.fn(async () => rows),
  playerPhotoUrl: (p: string) => `https://photos.test/${p}`,
  savePlayerPhotoRow: (row: unknown) => saveRow(row),
  removePlayerPhotoFiles: (paths: string[]) => removeFiles(paths),
  deletePlayerPhotoRow: vi.fn(async () => {}),
  uploadPlayerPhoto: vi.fn(async () => {}),
}))
const { PlayersPage } = await import('../pages/Players')
const { useDataStore } = await import('../store/data')
const { refreshPlayerPhotos, resetPlayerPhotos } = await import('../hooks/usePlayerPhotos')

/** the photo dialog once its own file is here (components/ui/lazy; until then a sheet of the same name waits) */
const desk = async () => (await screen.findByRole('button', { name: '儲存' }, { timeout: 10_000 })).closest<HTMLElement>('[role="dialog"][aria-label="球員卡照片"]')!
const signIn = (role: 'recorder' | 'admin' | null) => useDataStore.setState({
  base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS,
  cloud: { ...useDataStore.getState().cloud, configured: true, authReady: true, user: role ? ({ id: 'u1', email: 'a@team.tw' } as User) : null, isEditor: !!role, role },
})
const page = (name: string) => render(<MemoryRouter initialEntries={[`/players?player=${encodeURIComponent(name)}`]}><Routes><Route path="/players" element={<PlayersPage />} /></Routes></MemoryRouter>)
beforeEach(() => { resetPlayerPhotos(); rows = [{ player: star, bg: 'bg/a.webp', fg: 'fg/b.webp', look: { bg: { x: 30, dim: 0.4 }, fg: { x: 65 } }, updated_at: '2026-12-05' }] })
afterEach(() => { cleanup(); vi.clearAllMocks(); try { localStorage.clear() } catch { /* none */ } })

describe('a stored look', () => {
  it('is cleaned: anything missing or out of range falls back to the default', () => {
    expect(cleanLook(null)).toEqual(DEFAULT_LOOK)
    const l = cleanLook({ bg: { x: 130, y: 'top', zoom: 9, dim: -1 }, fg: { x: 60, size: 0.1 } })
    expect(l.bg).toEqual({ x: 100, y: DEFAULT_LOOK.bg.y, zoom: 2.5, dim: 0 })
    expect(l.fg).toEqual({ x: 60, size: 0.6, bright: 1, soft: 0.5, px: 50 })
    expect(cleanLook({ fg: { bright: 9, soft: -2 } }).fg).toMatchObject({ bright: 1.6, soft: 0 })
    // the phone's own position (the dialog's 手機 preview moves it)
    expect(cleanLook({ fg: { px: 3 } }).fg.px).toBe(10)
    expect(cleanLook({ fg: { px: 35 } }).fg.px).toBe(35)
  })
  it('each new file gets a fresh name in its folder', () => {
    expect(photoPath('bg', 'image/webp')).toMatch(/^bg\/[\w-]+\.webp$/)
    expect(photoPath('fg', 'image/png')).toMatch(/^fg\/[\w-]+\.png$/)
    expect(photoPath('fg', 'image/png')).not.toBe(photoPath('fg', 'image/png'))
  })
})

describe('the front photo\'s soft halo', () => {
  // a 60 × 60 picture with the subject a 10 × 30 block standing on its bottom edge
  const w = 60, h = 60
  const mask = new Uint8ClampedArray(w * h)
  for (let y = 30; y < 60; y++) for (let x = 25; x < 35; x++) mask[y * w + x] = 255
  it('0 keeps the hard cut-out', () => {
    const a = featherAlpha(mask, w, h, 0)
    expect(a[45 * w + 30]).toBe(1); expect(a[45 * w + 20]).toBe(0)
  })
  it('keeps the subject, shows a little round him fading out, and nothing far away or at the picture\'s edge', () => {
    const a = featherAlpha(mask, w, h, 1)
    expect(a[45 * w + 30]).toBe(1) // the subject
    expect(a[45 * w + 21]).toBeGreaterThan(0.15) // just beside him
    expect(a[45 * w + 21]).toBeLessThan(1)
    expect(a[10 * w + 2]).toBeLessThan(0.02) // far away
    expect(a[59 * w + 30]).toBe(0) // where the photo cuts him off
    expect(a[45 * w + 22]).toBeGreaterThan(a[45 * w + 18]) // fading outwards
  })
})

describe('the 球員 card', () => {
  it('shows the player\'s background and cut-out to anyone, where they were placed', async () => {
    signIn(null)
    const { container } = page(star)
    await waitFor(() => expect(container.querySelector('[data-photo-planes]')).toBeTruthy())
    const imgs = [...container.querySelectorAll<HTMLImageElement>('[data-photo-planes] img')]
    // (the background twice: the whole card, and the sharp band a phone shows on top)
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['https://photos.test/bg/a.webp', 'https://photos.test/bg/a.webp', 'https://photos.test/fg/b.webp'])
    expect(imgs[0].style.objectPosition).toBe('30% 40%')
    expect(imgs[2].style.getPropertyValue('--fg-x')).toBe('65%')
    expect(imgs[2].style.getPropertyValue('--fg-px')).toBe('50%')
    // no button for anyone but an admin
    expect(screen.queryByRole('button', { name: '照片' })).toBeNull()
  })
  it('a player without photos keeps the drawn backdrop', async () => {
    signIn(null)
    const other = SEED_DATASET.roster[4].name
    const { container } = page(other)
    await act(async () => { await refreshPlayerPhotos() })
    expect(container.querySelector('[data-photo-planes]')).toBeNull()
  })
  it('a recorder gets no 照片 button; an admin does, and saving keeps the files and stores the new look', async () => {
    signIn('recorder')
    page(star)
    await act(async () => { await refreshPlayerPhotos() })
    expect(screen.queryByRole('button', { name: '照片' })).toBeNull()
    cleanup()
    signIn('admin')
    page(star)
    fireEvent.click(await screen.findByRole('button', { name: '照片' }))
    const dialog = await desk()
    const save = within(dialog).getByRole('button', { name: '儲存' })
    expect(save).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('變暗'), { target: { value: '0.6' } })
    expect(save).toBeEnabled()
    await act(async () => { fireEvent.click(save) })
    expect(saveRow).toHaveBeenCalledWith({ player: star, bg: 'bg/a.webp', fg: 'fg/b.webp', look: { bg: { x: 30, y: 40, zoom: 1, dim: 0.6 }, fg: { x: 65, size: 0.94, bright: 1, soft: 0.5, px: 50 } } })
    expect(removeFiles).toHaveBeenCalledWith([])
  })
  it('taking a photo away removes its file once saved', async () => {
    signIn('admin')
    page(star)
    fireEvent.click(await screen.findByRole('button', { name: '照片' }))
    const dialog = await desk()
    fireEvent.click(within(within(dialog).getByRole('region', { name: '前景照片' })).getByRole('button', { name: '拿掉' }))
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '儲存' })) })
    expect(saveRow).toHaveBeenCalledWith(expect.objectContaining({ bg: 'bg/a.webp', fg: null }))
    expect(removeFiles).toHaveBeenCalledWith(['fg/b.webp'])
  })
})

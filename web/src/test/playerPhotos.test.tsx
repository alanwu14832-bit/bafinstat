/**
 * 球員卡照片 (2026-12-05): the 球員 card shows a player's photos to everyone; only 管理者 get the 照片 button and dialog. The card is
 * the page's opening since 2026-12-24 (components/ui/PlayerArt): a front photo stands in front of its background, a background alone
 * shows him lit in it, and a row from the old card is read so he stays as large as he was placed.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { cleanLit, cleanLook, cleanWho, DEFAULT_LIT, DEFAULT_LOOK, LOOK_VERSION, photoPath } from '../data/playerPhotos'
import { featherAlpha } from '../lib/cutoutMath'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'
import { battingLead } from '../data/playerLead'
import { PlayerLead } from '../components/ui/PlayerLead'

const star = SEED_DATASET.roster[2].name
let rows: { player: string; bg: string | null; fg: string | null; look: unknown; updated_at: string }[] | null = []
const saveRow = vi.fn(async (_row: unknown) => {})
const removeFiles = vi.fn(async (_paths: string[]) => {})
/** where he stands in two photos saved before that was worked out on saving (each site has its own file of them; 霸龍's is empty) */
const places = vi.hoisted(() => ({ r: 1.5, x: 40, y: 20, w: 20, h: 70, c: 50, m: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }))
vi.mock('../data/photoWho.json', () => ({ default: { 'bg/known.jpg': places, 'fg/known.png': places } }))
vi.mock('../data/supabase', async (orig) => ({
  ...(await orig<typeof import('../data/supabase')>()),
  fetchPlayerPhotos: vi.fn(async () => rows),
  playerPhotoUrl: (p: string) => `https://photos.test/${p}`,
  savePlayerPhotoRow: (row: unknown) => saveRow(row),
  removePlayerPhotoFiles: (paths: string[]) => removeFiles(paths),
  deletePlayerPhotoRow: vi.fn(async () => {}),
  uploadPlayerPhoto: (path: string) => upload(path),
}))
/** the pictures' own work (canvas, the 55 MB model) stands in: what is tested is what gets saved, and when */
const upload = vi.fn(async (_path: string) => {})
let seen: Promise<unknown> = Promise.resolve({ mask: null })
vi.mock('../lib/storyImage', async (orig) => ({ ...(await orig<typeof import('../lib/storyImage')>()), loadPhoto: async () => ({ width: 30, height: 20 }) }))
vi.mock('../lib/cutout', async (orig) => ({ ...(await orig<typeof import('../lib/cutout')>()), canCutout: () => true, removeBackground: () => seen, whoOf: () => who }))
vi.mock('../data/playerPhotos', async (orig) => ({ ...(await orig<typeof import('../data/playerPhotos')>()), encodePhoto: async () => new Blob(['x'], { type: 'image/webp' }) }))
const { PlayersPage } = await import('../pages/Players')
const { useDataStore } = await import('../store/data')
const { refreshPlayerPhotos, resetPlayerPhotos } = await import('../hooks/usePlayerPhotos')
const { fetchPlayerPhotos } = await import('../data/supabase')

/** the photo dialog once its own file is here (components/ui/lazy; until then a sheet of the same name waits) */
const desk = async () => (await screen.findByRole('button', { name: '儲存' }, { timeout: 10_000 })).closest<HTMLElement>('[role="dialog"][aria-label="球員卡照片"]')!
/** a small mask (one clear pixel) and his box in the photo */
const who = places
/** the window's width queries answer yes (a computer) or no (jsdom as it is) */
const media = (wide: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: wide && /min-width/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false }))
const signIn = (role: 'recorder' | 'admin' | null) => useDataStore.setState({
  base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS,
  cloud: { ...useDataStore.getState().cloud, configured: true, authReady: true, user: role ? ({ id: 'u1', email: 'a@team.tw' } as User) : null, isEditor: !!role, role },
})
const page = (name: string) => render(<MemoryRouter initialEntries={[`/players?player=${encodeURIComponent(name)}`]}><Routes><Route path="/players" element={<PlayersPage />} /></Routes></MemoryRouter>)
beforeEach(() => { resetPlayerPhotos(); rows = [{ player: star, bg: 'bg/a.webp', fg: 'fg/b.webp', look: { bg: { x: 30, dim: 0.4 }, fg: { x: 65 } }, updated_at: '2026-12-05' }] })
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); try { localStorage.clear() } catch { /* none */ } })

describe('a stored look', () => {
  it('is cleaned: anything missing or out of range falls back to the default', () => {
    expect(cleanLook(null)).toEqual(DEFAULT_LOOK)
    const l = cleanLook({ bg: { x: 130, y: 'top', zoom: 9, dim: -1 }, fg: { x: 60, size: 0.1 } })
    expect(l.bg).toEqual({ x: 100, y: DEFAULT_LOOK.bg.y, zoom: 2.5, dim: 0 })
    expect(cleanLook({ v: LOOK_VERSION, fg: { x: 60, size: 0.1 } }).fg).toEqual({ x: 60, size: 0.6, bright: 1, soft: 0.5, px: 64 })
    expect(cleanLook({ fg: { bright: 9, soft: -2 } }).fg).toMatchObject({ bright: 1.6, soft: 0 })
    // the phone's own position (the dialog's 手機 preview moves it)
    expect(cleanLook({ fg: { px: 3 } }).fg.px).toBe(10)
    expect(cleanLook({ fg: { px: 35 } }).fg.px).toBe(35)
  })
  it('from the card of 2026-12-05 (no version): the front photo is as large in the lower opening as it was on that card', () => {
    // 0.75 of 674 px is what 1.05 of 480 px is; never past the slider's end
    expect(cleanLook({ fg: { size: 0.75 } }).fg.size).toBe(1.05)
    expect(cleanLook({ fg: { size: 1.3 } }).fg.size).toBe(1.6)
    // the middle was the phone's default then, and the words have that side now: moved ones stay
    expect(cleanLook({ fg: { px: 50 } }).fg.px).toBe(DEFAULT_LOOK.fg.px)
    expect(cleanLook({ fg: { px: 72 } }).fg.px).toBe(72)
    // a row saved since is read as it stands
    expect(cleanLook({ v: LOOK_VERSION, fg: { size: 0.75, px: 50 } }).fg).toMatchObject({ size: 0.75, px: 50 })
  })
  it('where he stands when he is lit: nothing until he is moved, then kept within the opening', () => {
    expect(cleanLook({ bg: { x: 30 } }).lit).toBeUndefined()
    expect(cleanLit('left')).toBeUndefined()
    expect(cleanLit({ x: 60 })).toEqual({ ...DEFAULT_LIT, x: 60 })
    expect(cleanLit({ x: 2, px: 99, size: 7 })).toEqual({ x: 30, px: 90, size: 1.6 })
  })
  it('this site\'s own file of places: every one can be used', async () => {
    const own = (await vi.importActual<{ default: Record<string, unknown> }>('../data/photoWho.json')).default
    for (const [k, v] of Object.entries(own)) { expect(k, k).toMatch(/(^|\/)(bg|fg)\/[\w-]+\.(jpe?g|png|webp)$/); expect(cleanWho(v), k).toBeTruthy() }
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
    await waitFor(() => expect(container.querySelector('#p-card [data-stage="front"]')).toBeTruthy())
    const imgs = [...container.querySelectorAll<HTMLImageElement>('[data-stage] img')]
    // (2026-12-24: one picture fills the opening at every width; the old card drew the background twice on a phone)
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual(['https://photos.test/bg/a.webp', 'https://photos.test/fg/b.webp'])
    expect(imgs[0].style.objectPosition).toBe('30% 40%')
    // (jsdom's window is a phone's: his place there, not the computer's 65%)
    expect(imgs[1].style.left).toBe(`${DEFAULT_LOOK.fg.px}%`)
    // decoration: the name beside it is the heading
    expect(container.querySelector('[data-stage]')).toHaveAttribute('aria-hidden')
    // no button for anyone but an admin
    expect(screen.queryByRole('button', { name: '照片' })).toBeNull()
  })
  it('a background alone: he is lit in it, the rest of it dark; nobody found in it, it is shown as it was placed', async () => {
    signIn(null)
    rows = [{ player: star, bg: 'bg/a.webp', fg: null, look: { who }, updated_at: '2026-12-24' }]
    const { container } = page(star)
    await waitFor(() => expect(container.querySelector('#p-card [data-stage="lit"]')).toBeTruthy())
    // (the photo dark, and once more through his mask: components/ui/Portrait)
    expect(container.querySelector('[data-stage] [data-portrait="photo"]')).toBeTruthy()
    cleanup()
    rows = [{ player: star, bg: 'bg/a.webp', fg: null, look: { bg: { x: 30 } }, updated_at: '2026-12-24' }]
    resetPlayerPhotos()
    const again = page(star).container
    await waitFor(() => expect(again.querySelector('#p-card [data-stage="plain"]')).toBeTruthy())
    expect(again.querySelector<HTMLImageElement>('[data-stage] img')!.style.objectPosition).toBe('30% 40%')
  })
  it('a front photo known to show him at bat leads on 打擊; on 投球 he is lit in the background he pitches in, and the 照片 dialog says so', async () => {
    signIn('admin')
    // (a front photo is in data/photoWho.json only when it shows him at bat)
    const known = (kind: 'bg/' | 'fg/') => (kind === 'bg/' ? 'bg/known.jpg' : 'fg/known.png')
    rows = [{ player: star, bg: known('bg/'), fg: known('fg/'), look: {}, updated_at: '2026-12-24' }]
    const { container } = page(star)
    await waitFor(() => expect(container.querySelector('#p-card [data-stage="front"]')).toBeTruthy())
    // only he is drawn: what stood behind him in that photo stays out of this one
    const srcs = () => [...new Set([...container.querySelectorAll<HTMLImageElement>('#p-card [data-stage] img')].map((i) => i.getAttribute('src')))]
    expect(srcs()).toContain(`https://photos.test/${known('fg/')}`)
    expect([...container.querySelectorAll<HTMLImageElement>('#p-card [data-stage] img')].at(-1)!.style.maskImage).toContain('data:image/')
    fireEvent.click(screen.getByRole('tab', { name: /^投球/ }))
    expect(container.querySelector('#p-card [data-stage="lit"]')).toBeTruthy()
    expect(srcs()).toEqual([`https://photos.test/${known('bg/')}`])
    fireEvent.click(screen.getByRole('button', { name: '照片' }))
    const dialog = await desk()
    expect(within(dialog).getByText(/投球頁改放背景照片裡的他/)).toBeInTheDocument()
    fireEvent.click(within(within(dialog).getByRole('region', { name: '前景照片' })).getByRole('button', { name: '拿掉' }))
    expect(within(dialog).queryByText(/投球頁改放背景照片裡的他/)).toBeNull()
  })
  it('the words come in with a new player, not with another photo of the same one', () => {
    const lead = (name: string, bg: string) => <PlayerLead name={name} number="1" data={battingLead(undefined)} photo={{ bg, look: DEFAULT_LOOK }} />
    const animate = vi.fn(() => ({}) as Animation), had = Element.prototype.animate
    Element.prototype.animate = animate
    try {
      const view = render(lead('甲', 'https://photos.test/1.webp')), heldBack = () => view.getByRole('heading', { name: /^[甲乙]$/ }).closest<HTMLElement>('.flex-1')!.style.opacity
      // (held back until his picture is here, at most 1.5 s)
      expect(heldBack()).toBe('0')
      view.rerender(lead('甲', 'https://photos.test/2.webp'))
      expect(heldBack()).toBe('')
      view.rerender(lead('乙', 'https://photos.test/3.webp'))
      expect(heldBack()).toBe('0')
    } finally { Element.prototype.animate = had }
  })
  it('a player without photos has his number for a picture', async () => {
    signIn(null)
    const other = SEED_DATASET.roster[4]
    const { container } = page(other.name)
    await act(async () => { await refreshPlayerPhotos() })
    const stage = container.querySelector('#p-card [data-stage]')!
    expect(stage).toHaveAttribute('data-stage', 'number')
    expect(stage.querySelector('img')).toBeNull()
    expect(stage.textContent).toBe(other.number)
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
    expect(saveRow).toHaveBeenCalledWith({ player: star, bg: 'bg/a.webp', fg: 'fg/b.webp', look: { bg: { x: 30, y: 40, zoom: 1, dim: 0.6 }, fg: { x: 65, size: 1, bright: 1, soft: 0.5, px: 64 }, who: undefined, v: LOOK_VERSION } })
    await waitFor(() => expect(removeFiles).toHaveBeenCalledWith([]))
  })
  it('the preview is the opening itself, with the page\'s own numbers in it; 電腦 and 手機 each move the player there', async () => {
    media(true)
    signIn('admin')
    page(star)
    fireEvent.click(await screen.findByRole('button', { name: '照片' }))
    const dialog = await desk()
    const shown = () => within(dialog).getByRole('img', { name: /上的樣子$/ })
    expect(shown()).toHaveAccessibleName('電腦上的樣子')
    const own = document.querySelector('#p-card .figure')!.textContent
    expect(shown().textContent).toContain(own)
    const front = within(dialog).getByRole('region', { name: '前景照片' })
    fireEvent.change(within(front).getByLabelText('位置'), { target: { value: '80' } })
    expect(shown().querySelectorAll('img')[1].style.left).toBe('80%')
    fireEvent.click(within(dialog).getByRole('tab', { name: '手機' }))
    expect(shown()).toHaveAccessibleName('手機上的樣子')
    expect(shown().querySelectorAll('img')[1].style.left).toBe('64%')
    fireEvent.change(within(front).getByLabelText('位置'), { target: { value: '70' } })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '儲存' })) })
    expect(saveRow).toHaveBeenCalledWith(expect.objectContaining({ look: expect.objectContaining({ fg: expect.objectContaining({ x: 80, px: 70 }) }) }))
  })
  it('a background with him found in it: 位置 and 大小 move him, not the photo', async () => {
    media(true)
    signIn('admin')
    rows = [{ player: star, bg: 'bg/a.webp', fg: null, look: { who }, updated_at: '2026-12-24' }]
    page(star)
    fireEvent.click(await screen.findByRole('button', { name: '照片' }))
    const dialog = await desk()
    const back = within(within(dialog).getByRole('region', { name: '背景照片' }))
    // (he is lit on a dark ground of its own: how dark the photo is and which part of it shows are not asked)
    for (const gone of ['變暗', '左右', '上下', '放大']) expect(back.queryByLabelText(gone)).toBeNull()
    fireEvent.change(back.getByLabelText('大小'), { target: { value: '1.1' } })
    fireEvent.click(within(dialog).getByRole('tab', { name: '手機' }))
    fireEvent.change(back.getByLabelText('位置'), { target: { value: '80' } })
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '儲存' })) })
    expect(saveRow).toHaveBeenCalledWith(expect.objectContaining({ fg: null, look: expect.objectContaining({ who, lit: { x: DEFAULT_LIT.x, px: 80, size: 1.1 }, v: LOOK_VERSION }) }))
  })
  it('照片 reads the list of photos first: the dialog waits for it, then starts from what is saved', async () => {
    signIn('admin')
    // (the reading the test before this one left behind ends first)
    await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
    resetPlayerPhotos()
    page(star)
    const button = await screen.findByRole('button', { name: '照片' })
    let arrive = () => {}
    vi.mocked(fetchPlayerPhotos).mockImplementationOnce(() => new Promise((done) => { arrive = () => done(rows as never) }))
    fireEvent.click(button)
    await act(async () => { await new Promise((r) => setTimeout(r, 30)) })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button).toBeDisabled()
    await act(async () => { arrive() })
    const dialog = await desk()
    expect(within(dialog).getByLabelText('變暗')).toHaveValue('0.4')
    expect(within(dialog).getByRole('button', { name: '儲存' })).toBeDisabled()
  })
  it('taking a photo away removes its file once saved', async () => {
    signIn('admin')
    page(star)
    fireEvent.click(await screen.findByRole('button', { name: '照片' }))
    const dialog = await desk()
    fireEvent.click(within(within(dialog).getByRole('region', { name: '前景照片' })).getByRole('button', { name: '拿掉' }))
    await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '儲存' })) })
    expect(saveRow).toHaveBeenCalledWith(expect.objectContaining({ bg: 'bg/a.webp', fg: null }))
    await waitFor(() => expect(removeFiles).toHaveBeenCalledWith(['fg/b.webp']))
  })
})

/** 2026-12-24: a slow or lost answer from the cloud used to save an empty look over the stored one, or delete the photo just saved. */
describe('照片 on a bad line', () => {
  const open = async () => {
    signIn('admin')
    page(star)
    fireEvent.click(await screen.findByRole('button', { name: '照片' }))
    return desk()
  }
  const pick = async (dialog: HTMLElement) => { await act(async () => { fireEvent.change(within(dialog).getByLabelText('選背景照片'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } }) }) }
  const save = (dialog: HTMLElement) => act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '儲存' })) })
  beforeEach(() => { seen = Promise.resolve({ mask: null }); vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:new', revokeObjectURL: () => {} })) })

  it('the list cannot be read: no dialog that starts from nothing, a line that says so, and 再試一次', async () => {
    signIn('admin')
    page(star)
    const button = await screen.findByRole('button', { name: '照片' })
    vi.mocked(fetchPlayerPhotos).mockRejectedValueOnce(new Error('Failed to fetch'))
    await act(async () => { fireEvent.click(button) })
    expect(await screen.findByText('讀不到目前的照片，還不能改')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '再試一次' }))
    expect(within(await desk()).getByLabelText('變暗')).toHaveValue('0.4')
  })
  it('the answer to a save is lost, but it was saved: the dialog closes, only the replaced file goes', async () => {
    const dialog = await open()
    await pick(dialog)
    saveRow.mockImplementationOnce(async (row) => { rows = [{ ...(row as NonNullable<typeof rows>[number]), updated_at: '2026-12-24' }]; throw new Error('Failed to fetch') })
    await save(dialog)
    await waitFor(() => expect(screen.queryByRole('button', { name: '儲存' })).toBeNull())
    const kept = upload.mock.calls[0][0]
    expect(kept).toMatch(/^bg\//)
    expect(rows![0]).toMatchObject({ bg: kept, fg: 'fg/b.webp', look: { who } })
    expect(removeFiles).toHaveBeenCalledWith(['bg/a.webp'])
    expect(removeFiles.mock.calls.flat(2)).not.toContain(kept)
  })
  it('it was not saved: the error stands, the new file goes, the saved ones stay', async () => {
    const dialog = await open()
    await pick(dialog)
    saveRow.mockRejectedValueOnce(new Error('權限不足'))
    await save(dialog)
    expect(await within(dialog).findByText('權限不足')).toBeInTheDocument()
    expect(removeFiles.mock.calls).toEqual([[[upload.mock.calls[0][0]]]])
  })
  it('nobody can say whether it was saved: no file is removed', async () => {
    const dialog = await open()
    await pick(dialog)
    saveRow.mockRejectedValueOnce(new Error('Failed to fetch'))
    vi.mocked(fetchPlayerPhotos).mockRejectedValueOnce(new Error('Failed to fetch'))
    await save(dialog)
    expect(await within(dialog).findByText('Failed to fetch')).toBeInTheDocument()
    expect(removeFiles.mock.calls.flat(2)).toEqual([])
  })
  it('the search for him in a new photo takes too long: saved without it after a minute, and said', async () => {
    const dialog = await open()
    seen = new Promise(() => {})
    await pick(dialog)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    try {
      await save(dialog)
      expect(within(dialog).getByRole('button', { name: /儲存|存/ })).toBeDisabled()
      expect(within(dialog).getByRole('region', { name: '背景照片' }).closest('fieldset')).toBeDisabled()
      expect(saveRow).not.toHaveBeenCalled()
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    } finally { vi.useRealTimers() }
    expect(saveRow).toHaveBeenCalledWith(expect.objectContaining({ bg: upload.mock.calls[0][0], look: expect.objectContaining({ who: undefined }) }))
    expect(await screen.findByText(/照片存好了，但還沒找到照片裡的球員/)).toBeInTheDocument()
  })
  it('a photo that is no longer there: his number stands in for it', async () => {
    signIn(null)
    const { container } = page(star)
    await waitFor(() => expect(container.querySelector('#p-card [data-stage="front"]')).toBeTruthy())
    const imgs = () => [...container.querySelectorAll<HTMLImageElement>('#p-card [data-stage] img')]
    fireEvent.error(imgs()[1])
    await waitFor(() => expect(container.querySelector('#p-card [data-stage="plain"]')).toBeTruthy())
    fireEvent.error(imgs()[0])
    await waitFor(() => expect(container.querySelector('#p-card [data-stage="number"]')).toBeTruthy())
  })
})

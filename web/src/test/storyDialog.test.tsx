import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { StoryDialog } from '../components/ui/StoryDialog'
import { useDataStore } from '../store/data'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'
import { battingLines, pitchingLines } from '../data/stats'
import { storyPlayers } from '../data/storyCard'

const game = SEED_DATASET.games[0]
const hitter = battingLines(SEED_DATASET, SEED_DATASET.batting.filter((p) => p.gameId === game.id)).sort((a, b) => b.pa - a.pa)[0].name
const pitcher = pitchingLines(SEED_DATASET.pitching.filter((p) => p.gameId === game.id), [game]).sort((a, b) => b.outs - a.outs)[0].name
const show = (props: { player?: string; gameId?: string }) => render(<MemoryRouter><StoryDialog open onClose={() => undefined} {...props} /></MemoryRouter>)
const headline = () => screen.getByLabelText('亮點文字（可以自己改）') as HTMLTextAreaElement

describe('分享限時動態', () => {
  beforeAll(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext })
  beforeEach(() => { localStorage.removeItem('bafin.story.style.v1'); localStorage.removeItem('bafin.story.picks.v1'); useDataStore.setState({ base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS }) })
  afterEach(() => cleanup())

  it('球員頁: his kinds of card, his games, and a sentence he can reword and put back', () => {
    show({ player: hitter })
    const dlg = screen.getByRole('dialog', { name: '分享限時動態' })
    expect(within(dlg).getByRole('tab', { name: '單場打擊' })).toHaveAttribute('aria-selected', 'true')
    expect(within(dlg).getByRole('tab', { name: '本季打擊' })).toBeInTheDocument()
    const auto = headline().value
    expect(auto).toMatch(/打數 \d+ 安打/)
    fireEvent.change(headline(), { target: { value: '第五局追平的一棒' } })
    expect(headline().value).toBe('第五局追平的一棒')
    expect(within(dlg).getByRole('img').getAttribute('aria-label')).toContain('第五局追平的一棒')
    fireEvent.click(within(dlg).getByRole('button', { name: /還原/ }))
    expect(headline().value).toBe(auto)
    // another kind of card starts from its own sentence
    fireEvent.change(headline(), { target: { value: '自己寫的' } })
    fireEvent.click(within(dlg).getByRole('tab', { name: '本季打擊' }))
    expect(headline().value).toMatch(/^\d+ 場 \d+ 打數/)
    expect(within(dlg).getByRole('button', { name: '下載圖片' })).toBeEnabled()
    // the photos and the look are on their own panels
    fireEvent.click(within(dlg).getByRole('tab', { name: '照片' }))
    expect(within(dlg).getByLabelText('選背景照片')).toHaveAttribute('accept', 'image/*')
    expect(within(dlg).getByLabelText('選前景照片 1')).toHaveAttribute('accept', 'image/*')
    expect(within(dlg).getByRole('button', { name: '滿版照片' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(dlg).getByRole('button', { name: '純數據' }))
    expect(within(dlg).getByRole('button', { name: '純數據' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(dlg).getByRole('tab', { name: '文字' }))
    fireEvent.click(within(dlg).getByRole('button', { name: '大數字' }))
    fireEvent.click(within(dlg).getByLabelText('顯示'))
    expect(within(dlg).getByRole('button', { name: '大數字' })).toHaveClass('line-through')
    // a poster template: its own blocks of text, a title and a stat line to reword
    fireEvent.click(within(dlg).getByRole('tab', { name: '照片' }))
    fireEvent.click(within(dlg).getByRole('button', { name: '斜切海報' }))
    fireEvent.click(within(dlg).getByRole('tab', { name: '文字' }))
    expect(within(dlg).getByRole('button', { name: '姓名' })).toBeInTheDocument()
    expect(within(dlg).queryByRole('button', { name: '大數字' })).toBeNull()
    fireEvent.click(within(dlg).getByRole('tab', { name: '內容' }))
    expect((within(dlg).getByLabelText('海報標題（用「/」換行）') as HTMLInputElement).value).toBe('PLAYER OF THE GAME')
    expect((within(dlg).getByLabelText('數據行（可以自己改）') as HTMLInputElement).value).toMatch(/AVG/)   // the 本季打擊 card is open here
    fireEvent.click(within(dlg).getByRole('tab', { name: '照片' }))
    fireEvent.click(within(dlg).getByRole('button', { name: '純數據' }))
    fireEvent.click(within(dlg).getByRole('tab', { name: '圖層' }))
    expect(within(dlg).getByText('背景（照片、底色、色塊；固定在最下面）')).toBeInTheDocument()
    fireEvent.click(within(dlg).getByRole('tab', { name: '照片' }))
    // the look is kept on this device for the next card
    const saved = JSON.parse(localStorage.getItem('bafin.story.style.v1') ?? '{}')
    expect(saved.layout).toBe('plain')
    expect(saved.text.big.show).toBe(false)
    fireEvent.click(within(dlg).getByRole('button', { name: '版面回到預設' }))
    expect(JSON.parse(localStorage.getItem('bafin.story.style.v1') ?? '{}').text.big.show).toBe(true)
  })

  it('比賽頁: pick any of our players in that game; a pitcher gets 單場投球', () => {
    show({ gameId: game.id })
    const dlg = screen.getByRole('dialog', { name: '分享限時動態' })
    const pick = within(dlg).getByLabelText('球員') as HTMLSelectElement
    expect([...pick.options].map((o) => o.value)).toEqual(storyPlayers(SEED_DATASET, game.id))
    fireEvent.change(pick, { target: { value: pitcher } })
    fireEvent.click(within(dlg).getByRole('tab', { name: '單場投球' }))
    expect(headline().value).toMatch(/局 \d+ 三振/)
    // (one game only: no game picker)
    expect(within(dlg).queryByLabelText('比賽')).toBeNull()
  })

  it('says so when there is nothing to make a card from', () => {
    show({ player: '沒上過場的人' })
    expect(screen.getByText('這位球員還沒有可以做成卡片的紀錄。')).toBeInTheDocument()
  })

  it('the reader picks the numbers on the card, in order, kept for that kind of card', () => {
    show({ player: hitter })
    const dlg = screen.getByRole('dialog', { name: '分享限時動態' })
    const group = within(dlg).getByRole('group', { name: /卡片上的數據/ })
    const chip = (label: string) => within(group).getByRole('button', { name: new RegExp(`^${label} `) })
    expect(chip('打數–安打')).toHaveAttribute('aria-pressed', 'true')
    expect(chip('壘打數')).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(chip('壘打數'))
    expect(chip('壘打數')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(chip('打數–安打'))
    expect(chip('打數–安打')).toHaveAttribute('aria-pressed', 'false')
    expect(JSON.parse(localStorage.getItem('bafin.story.picks.v1')!)['game-bat']).toContain('tb')
    fireEvent.click(within(group).getByRole('button', { name: /還原/ }))
    expect(chip('打數–安打')).toHaveAttribute('aria-pressed', 'true')
    expect(chip('壘打數')).toHaveAttribute('aria-pressed', 'false')
  })
})

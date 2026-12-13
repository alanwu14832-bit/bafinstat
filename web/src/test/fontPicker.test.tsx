import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { StoryDialog } from '../components/ui/StoryDialog'
import { useDataStore } from '../store/data'
import { SEED_DATASET } from '../data/seed'
import { DEFAULT_FILTERS } from '../data/types'
import { battingLines } from '../data/stats'

const game = SEED_DATASET.games[0]
const hitter = battingLines(SEED_DATASET, SEED_DATASET.batting.filter((p) => p.gameId === game.id)).sort((a, b) => b.pa - a.pa)[0].name

describe('限動字型選單 (2026-12-13)', () => {
  beforeAll(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext })
  beforeEach(() => { localStorage.removeItem('bafin.story.style.v1'); useDataStore.setState({ base: SEED_DATASET, demo: false, filters: DEFAULT_FILTERS }) })
  afterEach(() => cleanup())

  it('each face is a choice that shows the player\'s name; picking one is kept for the next card', () => {
    render(<MemoryRouter><StoryDialog open onClose={() => undefined} player={hitter} /></MemoryRouter>)
    const dlg = screen.getByRole('dialog', { name: '分享限時動態' })
    fireEvent.click(within(dlg).getByRole('tab', { name: '文字' }))
    const cjk = within(dlg).getByRole('radiogroup', { name: '中文字型' })
    expect(within(cjk).getByRole('radio', { name: /跟著版型/ })).toHaveAttribute('aria-checked', 'true')
    const huninn = within(cjk).getByRole('radio', { name: /粉圓/ })
    expect(huninn.textContent).toContain(hitter)
    fireEvent.click(huninn)
    expect(within(cjk).getByRole('radio', { name: /粉圓/ })).toHaveAttribute('aria-checked', 'true')
    const latin = within(dlg).getByRole('radiogroup', { name: '英文數字字型' })
    fireEvent.click(within(latin).getByRole('radio', { name: /校隊球衣/ }))
    expect(JSON.parse(localStorage.getItem('bafin.story.style.v1')!).fonts).toEqual({ latin: 'graduate', cjk: 'huninn' })
    // the Google faces' samples come from one stylesheet
    expect([...document.head.querySelectorAll('link[rel="stylesheet"]')].some((l) => (l as HTMLLinkElement).href.includes('Huninn'))).toBe(true)
  })
})

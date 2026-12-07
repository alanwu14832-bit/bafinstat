import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { BarChartCard } from '../components/charts/lazy'

/** 第一眼變快 (2026-12-07): the chart library comes on the side, and what the first page does not need waits for it. */
describe('charts on the side', () => {
  it('holds the card in place with its title until the chart arrives', async () => {
    const { container } = render(
      <BarChartCard title="各局得分" data={[{ name: '1', runs: 3 }, { name: '2', runs: 1 }]} series={[{ key: 'runs', label: '得分' }]} />,
    )
    // the title is there from the first render, on the placeholder
    expect(screen.getByText('各局得分')).toBeTruthy()
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy()
    await waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull(), { timeout: 5000 })
    expect(screen.getByText('各局得分')).toBeTruthy()
  })

  it('no stats page imports a chart card past the lazy wrapper', () => {
    for (const page of ['pages/Overview.tsx', 'pages/Batting.tsx', 'pages/Pitching.tsx', 'pages/Players.tsx', 'components/ui/SpeedCard.tsx']) {
      const src = readFileSync(resolve(__dirname, '..', page), 'utf8')
      expect(src, page).not.toMatch(/from '[^']*charts\/(BarChartCard|LineChartCard|AreaChartCard|RadarCard|DonutCard)'/)
    }
  })
})

describe('what waits for the first content', () => {
  it('runs the waiting callbacks once, and at once afterwards', async () => {
    vi.resetModules()
    const { markContentShown, whenContentShown } = await import('../lib/contentShown')
    const heard = vi.fn()
    window.addEventListener('bafin:content', heard)
    const a = vi.fn(), b = vi.fn(), late = vi.fn()
    whenContentShown(a)
    const cancel = whenContentShown(b)
    cancel()
    expect(a).not.toHaveBeenCalled()
    markContentShown()
    markContentShown()
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).not.toHaveBeenCalled()
    expect(heard).toHaveBeenCalledTimes(1)
    whenContentShown(late)
    expect(late).toHaveBeenCalledTimes(1)
    window.removeEventListener('bafin:content', heard)
  })

  it('the page asks for the fonts from boot.js, not with a stylesheet link of its own', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
    expect(html).toMatch(/<meta name="bafin-fonts" content="https:\/\/fonts\.googleapis\.com\/css2\?/)
    expect(html).not.toMatch(/<link[^>]+fonts\.googleapis\.com\/css2/)
    const boot = readFileSync(resolve(__dirname, '../../public/boot.js'), 'utf8')
    expect(boot).toContain("'bafin:content'")
    expect(boot).toContain('bafin.fonts.at')
  })
})

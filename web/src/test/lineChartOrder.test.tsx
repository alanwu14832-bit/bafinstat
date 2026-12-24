/**
 * Two games on one day (2026-12-24): their points share a label, and the line chart's tooltip gave the first one's numbers for both —
 * found on 投球's ERA／WHIP 走勢 with the 校隊's 10/13 and 10/14. `byOrder` places the points by their order.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { cloneElement, type ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LineChartCard } from '../components/charts/LineChartCard'

// (jsdom has no layout: the chart gets its size here)
vi.mock('recharts', async (original) => ({
  ...(await original<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) => cloneElement(children, { width: 600, height: 260 }),
}))
afterEach(() => cleanup())

const data = [{ name: '10/04', ERA: 1 }, { name: '10/10', ERA: 2.5 }, { name: '10/10', ERA: 2.67 }, { name: '11/01', ERA: 2 }]
/** what the tooltip says over each point, left to right */
async function read(byOrder: boolean): Promise<string[]> {
  const { container } = render(<LineChartCard title="走勢" data={data} byOrder={byOrder} series={[{ key: 'ERA', label: 'ERA', color: 'red' }]} formatValue={(v) => v.toFixed(2)} />)
  const chart = container.querySelector('.recharts-wrapper')!, out: string[] = []
  // (the points stand on the plot's whole width, the first on its left edge)
  const plot = container.querySelector('.recharts-cartesian-grid-horizontal line')!, x1 = Number(plot.getAttribute('x1')), x2 = Number(plot.getAttribute('x2'))
  for (let i = 0; i < data.length; i++) {
    await act(async () => { fireEvent.mouseMove(chart, { clientX: x1 + ((x2 - x1) * i) / (data.length - 1), clientY: 120 }); await new Promise((r) => setTimeout(r, 40)) })
    out.push(container.querySelector('.recharts-tooltip-wrapper')!.textContent!)
  }
  return out
}

describe('LineChartCard: two points of one day', () => {
  it('by their order, each point has its own numbers and still says its day', async () => {
    expect(await read(true)).toEqual(['10/04ERA1.00', '10/10ERA2.50', '10/10ERA2.67', '11/01ERA2.00'])
  })
  it('a click opens the game of its own point', async () => {
    const opened: number[] = []
    const { container } = render(<LineChartCard title="走勢" data={data} byOrder onPointClick={(d) => opened.push(d.ERA as number)} series={[{ key: 'ERA', label: 'ERA', color: 'red' }]} />)
    const chart = container.querySelector('.recharts-wrapper')!, plot = container.querySelector('.recharts-cartesian-grid-horizontal line')!
    const at = (i: number) => ({ clientX: Number(plot.getAttribute('x1')) + ((Number(plot.getAttribute('x2')) - Number(plot.getAttribute('x1'))) * i) / (data.length - 1), clientY: 120 })
    for (const i of [2, 1]) await act(async () => { fireEvent.mouseMove(chart, at(i)); await new Promise((r) => setTimeout(r, 40)); fireEvent.click(chart, at(i)) })
    expect(opened).toEqual([2.67, 2.5])
  })
})

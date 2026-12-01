/**
 * A chart with nothing to draw says why instead of leaving a blank card (2026-12-01: 打擊's OPS 排行 and 選球紀律 were
 * empty while nobody had reached 規定打席 yet).
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { BarChartCard } from '../components/charts/BarChartCard'

describe('BarChartCard with no data', () => {
  it('shows its empty text, not a blank plot', () => {
    render(<BarChartCard title="OPS 排行" data={[]} series={[{ key: 'ops', label: 'OPS' }]} emptyText="還沒有打者打滿 5 個打席" />)
    expect(screen.getByText('還沒有打者打滿 5 個打席')).toBeInTheDocument()
  })
})

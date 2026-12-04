import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SprayChart } from '../components/charts/SprayChart'
import { pctOf } from '../components/charts/FieldSlices'
import { useUiStore } from '../store/ui'

// 落點 codes: 7 = 左外野, 8 = 中外野, 6 = 游擊
const counts = Array(20).fill(0)
counts[7] = 3; counts[8] = 1; counts[6] = 296

describe('落點圖：百分比／數字', () => {
  beforeEach(() => useUiStore.setState({ sprayPct: false }))
  afterEach(() => cleanup())
  it('rounds a share to a whole percent, a ball that rounds to 0 reads <1', () => {
    expect(pctOf(3, 200)).toBe('2')
    expect(pctOf(1, 300)).toBe('<1')
    expect(pctOf(0, 200)).toBe('0')
  })
  it('one switch turns the figures into shares and back, and is remembered', () => {
    render(<SprayChart title="落點分佈" counts={counts} />)
    const field = () => screen.getByRole('img', { name: /落點分佈/ })
    expect(field()).toHaveAccessibleName('落點分佈：游擊 296、左外野 3、中外野 1')
    const sw = screen.getByRole('switch', { name: '百分比' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(sw)
    expect(sw).toHaveAttribute('aria-checked', 'true')
    expect(field()).toHaveAccessibleName('落點分佈：游擊 99%、左外野 1%、中外野 <1%')
    expect(localStorage.getItem('bafin.spray.pct.v1')).toBe('1')
    fireEvent.click(sw)
    expect(useUiStore.getState().sprayPct).toBe(false)
    expect(localStorage.getItem('bafin.spray.pct.v1')).toBeNull()
  })
  it('no switch on an empty chart', () => {
    render(<SprayChart title="落點分佈" counts={Array(20).fill(0)} />)
    expect(screen.queryByRole('switch')).toBeNull()
  })
})

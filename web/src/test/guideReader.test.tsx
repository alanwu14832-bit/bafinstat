/** 使用指南 (2026-12-22): someone who watches reads about the numbers first, a 紀錄員 about recording first; no setup sentences. */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useDataStore } from '../store/data'
import { GuidePage } from '../pages/Guide'

const cloud = useDataStore.getState().cloud
const headings = () => screen.getAllByRole('heading').map((h) => h.textContent ?? '')
const open = () => render(<MemoryRouter><GuidePage /></MemoryRouter>)

describe('使用指南', () => {
  afterEach(() => { cleanup(); useDataStore.setState({ cloud }) })
  it('a reader: 看數據 and 常見問題 come before every recorder and Excel step', () => {
    useDataStore.setState({ cloud: { ...cloud, configured: true, user: null, authReady: true, role: undefined } })
    open()
    const h = headings()
    expect(h.slice(1, 3)).toEqual(['賽後怎麼看數據', '常見問題'])
    expect(h.indexOf('用 Excel 記')).toBeGreaterThan(h.indexOf('比賽當天怎麼記'))
  })
  it('a 紀錄員: how to record first, the Excel file last of it', () => {
    open()   // (local mode: every level)
    const h = headings()
    expect(h[1]).toBe('比賽當天怎麼記')
    expect(h.indexOf('賽後怎麼看數據')).toBeGreaterThan(h.indexOf('用 Excel 記'))
  })
  it('says nothing of SQL files or of the ≡ menu', () => {
    const { container } = open()
    for (const gone of ['SQL', '.sql', 'Supabase', '≡', '逐打席・', '落點熱區', '打席開始時', '左下角「登入」']) expect(container.textContent, gone).not.toContain(gone)
  })
})

/** 數據字典 (2026-12-22): the plain sentences the tables' hints give, none of the maker's marks, and a search that knows the site's names. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useDataStore } from '../store/data'
import { hintFor } from '../data/glossary'
import dictionary from '../data/seed/stat_dictionary.json'
import { DictionaryPage } from '../pages/Dictionary'

const open = () => render(<MemoryRouter><DictionaryPage /></MemoryRouter>)
const search = (q: string) => { fireEvent.change(screen.getByRole('textbox', { name: '搜尋' }), { target: { value: q } }); return screen.queryAllByRole('listitem').map((x) => x.textContent ?? '') }

describe('數據字典', () => {
  const cloud = useDataStore.getState().cloud
  afterEach(() => { cleanup(); useDataStore.setState({ cloud }) })

  it('every entry has a plain explanation; no working marks and no 只看新增', () => {
    for (const t of dictionary) expect(hintFor(t.key), t.key).not.toBeNull()
    const { container } = open()
    expect(container.textContent).toContain('安打 ÷ 打數')
    for (const mark of ['新增', 'P0', 'P1', 'P2', '舊表', '總表', '本隊', '欄加總', 'RISP_AVG', 'cCS', '一致']) expect(container.textContent, mark).not.toContain(mark)
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
  it('finds a number by the other names the site uses', () => {
    open()
    expect(search('強擊率').some((t) => t.startsWith('Hard%'))).toBe(true)
    expect(search('好打席率').some((t) => t.startsWith('QAB%'))).toBe(true)
    const four = search('四死')
    expect(four.some((t) => t.startsWith('BB'))).toBe(true)
    expect(four.some((t) => t.startsWith('HBP'))).toBe(true)
    expect(search('百分位')).toHaveLength(1)
    expect(search('沒有這個')).toHaveLength(0)
  })
  it('「看排行」 only for a reader who may open that page', () => {
    open()
    expect(screen.getByRole('link', { name: '看 AVG 排行' })).toHaveAttribute('href', '/batting?sort=avg')
    cleanup()
    useDataStore.setState({ cloud: { ...cloud, configured: true, user: null, authReady: true, role: undefined } })
    open()
    // (the tests keep the gate on: VITE_TEAM_OPEN_STATS=0)
    expect(screen.queryByRole('link', { name: '看 AVG 排行' })).toBeNull()
    expect(screen.getByRole('link', { name: '看 勝率 排行' })).toBeInTheDocument()
  })
})

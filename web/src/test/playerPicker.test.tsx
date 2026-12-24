/** 換球員 (2026-12-05): the picker that opens at the player's name — search, position chips, keys. */
import { useRef, useState } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import { inGroup, matches, PlayerPicker, type PickerRow } from '../components/ui/PlayerPicker'

const rows: PickerRow[] = [
  { name: '王投手', number: '1', sub: 'P 投手', pos: ['P'], stats: ['ERA 1.50'] },
  { name: '李游擊', number: '12', sub: 'SS 游擊', pos: ['SS', 'P'], stats: ['AVG .300'] },
  { name: '陳外野', number: '21', sub: 'OF 外野手', pos: ['OF'], stats: ['無打席'], idle: true },
  { name: '林捕手', number: '7', sub: 'C 捕手', pos: ['C', '1B'], stats: ['AVG .250'] },
]

afterEach(cleanup)

describe('finding a player', () => {
  it('by any part of the name, or the start of the jersey number', () => {
    expect(rows.filter((r) => matches(r, '1')).map((r) => r.name)).toEqual(['王投手', '李游擊'])
    expect(rows.filter((r) => matches(r, '外野')).map((r) => r.name)).toEqual(['陳外野'])
    expect(rows.filter((r) => matches(r, ' ')).length).toBe(4)
  })
  it('by position, counting the second position too', () => {
    expect(rows.filter((r) => inGroup(r.pos, 'P')).map((r) => r.name)).toEqual(['王投手', '李游擊'])
    expect(rows.filter((r) => inGroup(r.pos, 'IF')).map((r) => r.name)).toEqual(['李游擊', '林捕手'])
  })
})

function Host({ onChoose }: { onChoose: (n: string) => void }) {
  const a = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(true)
  return <><button ref={a}>name</button><PlayerPicker open={open} onClose={() => setOpen(false)} anchor={a} rows={rows} selected="李游擊" onChoose={(n) => { onChoose(n); setOpen(false) }} total={4} /></>
}

describe('the picker', () => {
  it('narrows by the chips and the search, and picks with the keys', () => {
    const chose = vi.fn()
    render(<Host onChoose={chose} />)
    const list = screen.getByRole('listbox', { name: '球員名單' })
    expect(within(list).getAllByRole('option')).toHaveLength(4)
    expect(within(list).getByRole('option', { name: /李游擊/ })).toHaveAttribute('aria-selected', 'true')
    // 投手 counts the shortstop who also pitches
    fireEvent.click(screen.getByRole('button', { name: /投手/ }))
    expect(within(list).getAllByRole('option').map((o) => o.textContent)).toEqual([expect.stringContaining('王投手'), expect.stringContaining('李游擊')])
    expect(screen.getByText('2 / 4 人')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /全部/ }))
    // the search: the first match is in hand, ↓ moves, Enter picks
    const search = screen.getByRole('combobox', { name: '搜尋球員' })
    fireEvent.change(search, { target: { value: '1' } })
    expect(within(list).getAllByRole('option')).toHaveLength(2)
    fireEvent.keyDown(search, { key: 'ArrowDown' })
    fireEvent.keyDown(search, { key: 'Enter' })
    expect(chose).toHaveBeenCalledWith('李游擊')
  })
  it('on a phone the panel is as tall as its list, so the search pinned at its top stays (2026-12-24: for a player far down the list it was scrolled out of sight)', () => {
    render(<Host onChoose={() => {}} />)
    // (jsdom's window is a phone's, and measures nothing: the classes that keep it so)
    expect(document.getElementById('roster-panel')).toHaveClass('shrink-0', 'min-h-full')
    expect(screen.getByRole('combobox', { name: '搜尋球員' }).closest('.sticky')).toHaveClass('top-0')
    // and the player in hand is brought into view clear of the search above and the buttons below
    expect(screen.getByRole('option', { name: /李游擊/ })).toHaveClass('scroll-mt-44', 'scroll-mb-28')
  })
  it('says so when nothing matches', () => {
    render(<Host onChoose={() => {}} />)
    fireEvent.change(screen.getByRole('combobox', { name: '搜尋球員' }), { target: { value: '99' } })
    expect(screen.getByText('沒有符合的球員')).toBeInTheDocument()
  })
})

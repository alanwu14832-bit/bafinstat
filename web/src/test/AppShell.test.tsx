import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { NAV_ITEMS } from '../components/layout/nav'
import { useUiStore } from '../store/ui'

function renderShell(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppShell>
        <div>content</div>
      </AppShell>
    </MemoryRouter>,
  )
}

describe('AppShell', () => {
  beforeEach(() => {
    useUiStore.setState({ sidebarCollapsed: false, sidebarAuto: false, mobileNavOpen: false })
  })

  it('renders every nav link with the correct href', () => {
    renderShell()
    const nav = screen.getAllByRole('navigation', { name: '主選單' })[0]
    for (const item of NAV_ITEMS) {
      const link = nav.querySelector(`a[href="${item.to}"]`)
      expect(link, `link for ${item.label}`).not.toBeNull()
      expect(link).toHaveAttribute('aria-label', item.label)
    }
  })

  it('toggles the sidebar collapsed state and width', () => {
    renderShell()
    const sidebar = screen.getByTestId('sidebar')
    expect(sidebar).toHaveAttribute('data-collapsed', 'false')
    expect(sidebar.style.width).toBe('248px')

    fireEvent.click(screen.getByRole('button', { name: '收合側邊欄' }))
    expect(useUiStore.getState().sidebarCollapsed).toBe(true)
    expect(sidebar).toHaveAttribute('data-collapsed', 'true')

    // Ctrl+B expands it again.
    act(() => {
      fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
    })
    expect(useUiStore.getState().sidebarCollapsed).toBe(false)
    expect(sidebar).toHaveAttribute('data-collapsed', 'false')
  })

  describe('紀錄比賽 on a landscape touch screen', () => {
    const realMatchMedia = window.matchMedia
    const fakeMedia = (landscapeTouch: boolean) => {
      window.matchMedia = ((query: string) => ({
        matches: query.includes('pointer: coarse') ? landscapeTouch : false,
        media: query, onchange: null,
        addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia
    }
    afterEach(() => { window.matchMedia = realMatchMedia })

    it('folds the sidebar without changing the saved choice, and the toggle opens it again', () => {
      fakeMedia(true)
      renderShell('/record')
      const sidebar = screen.getByTestId('sidebar')
      expect(sidebar).toHaveAttribute('data-collapsed', 'true')
      expect(useUiStore.getState().sidebarCollapsed).toBe(false)

      fireEvent.click(screen.getByRole('button', { name: '展開側邊欄' }))
      expect(sidebar).toHaveAttribute('data-collapsed', 'false')
      expect(useUiStore.getState().sidebarCollapsed).toBe(false)
    })

    it('leaves other pages and non-touch screens alone', () => {
      fakeMedia(true)
      const { unmount } = renderShell('/batting')
      expect(screen.getByTestId('sidebar')).toHaveAttribute('data-collapsed', 'false')
      unmount()
      fakeMedia(false)
      renderShell('/record')
      expect(screen.getByTestId('sidebar')).toHaveAttribute('data-collapsed', 'false')
    })
  })
})

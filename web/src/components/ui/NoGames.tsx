import type { ReactNode } from 'react'
import { PageHeader } from '../layout/PageHeader'
import { activeFilterCount } from '../layout/FilterBar'
import { usePageFilters } from '../../hooks/usePageFilters'
import { useDataStore } from '../../store/data'
import { Button } from './Button'
import { Card } from './Card'
import { EmptyState } from './EmptyState'

/** A stats page whose filters leave no game (an opponent not played yet): said once, with the way back, instead of tiles
 *  that read ERA 0.00 and .000 as if they were results (2026-12-22). `children`: the page's 球員快看, which a link may open. */
export function NoGames({ title, children }: { title: string; children?: ReactNode }) {
  const filters = usePageFilters()
  const seasonFrom = useDataStore((s) => s.seasonFrom)
  const reset = useDataStore((s) => s.resetFilters)
  const filtered = activeFilterCount(filters, seasonFrom) > 0
  return (
    <>
      <PageHeader scoped title={title} />
      <Card><EmptyState title={filtered ? '這個篩選沒有比賽' : '還沒有比賽紀錄'} action={filtered ? <Button variant="outline" size="sm" onClick={reset}>重設篩選</Button> : undefined} /></Card>
      {children}
    </>
  )
}

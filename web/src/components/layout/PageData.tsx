import { useEffect, useState, type ReactNode } from 'react'
import { CloudOff } from 'lucide-react'
import { useArrival } from '../../hooks/useArrival'
import { useDataStore } from '../../store/data'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { Skeleton } from '../ui/Skeleton'

/** how long a page waits before it says the connection is slow */
const SLOW_MS = 8000

/** Under a page that is still waiting for its data after a while (a weak signal at the field): so, and a way to ask again. */
export function SlowNote({ again }: { again?: () => unknown } = {}) {
  const loadCloud = useDataStore((s) => s.loadCloud)
  const [asked, setAsked] = useState(0)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    const t = window.setTimeout(() => setSlow(true), SLOW_MS)
    return () => window.clearTimeout(t)
  }, [asked])
  if (!slow) return null
  return (
    <div role="status" className="flex items-center gap-3 flex-wrap text-[13px] text-ink-2">
      <span>網路有點慢，還在讀資料。</span>
      <Button variant="outline" size="sm" onClick={() => { setAsked((n) => n + 1); void (again ?? loadCloud)() }}>再讀一次</Button>
    </div>
  )
}

/** The shape of a page, while its file or the first data arrives. */
export function PageLoading({ note }: { note?: ReactNode }) {
  return (
    <div aria-busy="true" aria-label="載入中" className="flex flex-col gap-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-64 w-full" />
      {note}
    </div>
  )
}

/** The first data did not come and this device has no copy: say so, instead of 「沒有比賽」. `again`: what 再讀一次 reads on
 *  a page made of something else than the games (即時比分's list, 相簿). */
export function NoData({ again }: { again?: () => unknown } = {}) {
  const loadCloud = useDataStore((s) => s.loadCloud)
  return (
    <Card>
      <EmptyState icon={<CloudOff />} title="資料讀不出來" description="可能是網路不穩，連上之後會自動再讀一次。"
        action={<Button variant="outline" size="sm" onClick={() => void (again ?? loadCloud)()}>再讀一次</Button>} />
    </Card>
  )
}

/** A page made of the team's data: drawn once there is some. Its file is asked for at once, not after the data. */
export function WithData({ load, children }: { load?: () => Promise<unknown>; children: ReactNode }) {
  const at = useArrival()
  useEffect(() => { if (at !== 'here') void load?.().catch(() => undefined) }, [at, load])
  if (at === 'here') return <>{children}</>
  return at === 'failed' ? <NoData /> : <PageLoading note={<SlowNote />} />
}

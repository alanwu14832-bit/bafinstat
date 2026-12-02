import { useMemo, useState } from 'react'
import { Seg, SprayChart } from './SprayChart'
import { sprayCounts } from '../../data/stats'
import { isPA, type BattingPA } from '../../data/types'

type Hand = 'all' | 'L' | 'R'

/** 擊球落點 with 都看／左投／右投 beside the chart's own 全部／安打／出局 (數據呈現改版 C). */
export function SprayFilterCard({ rows, title = '落點分佈', className }: { rows: BattingPA[]; title?: string; className?: string }) {
  const [hand, setHand] = useState<Hand>('all')
  const counts = useMemo(() => sprayCounts(rows.filter((p) => isPA(p) && (hand === 'all' || p.oppHand === hand))), [rows, hand])
  return (
    <SprayChart className={className} title={title} subtitle="場內球落點；可以只看安打或出局、只看對左投或右投的球（沒記投手慣用手的打席，選左投或右投時不列入）"
      action={<Seg label="對哪種投手" value={hand} onChange={setHand} options={[{ value: 'all', text: '都看' }, { value: 'L', text: '左投' }, { value: 'R', text: '右投' }]} />}
      counts={counts.all} secondary={counts.hits} />
  )
}

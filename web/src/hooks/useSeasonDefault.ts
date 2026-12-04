import { useEffect, useMemo, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { effectiveDataset, useDataStore } from '../store/data'
import { isPracticeId } from '../data/types'
import { seasonOfDate, seasonRange } from '../data/seasons'
import { spansSeasons } from '../data/timeScale'

/**
 * 預設看本季 (2026-12-04, the user's pick A after a 150-game simulation): once the played games cover two seasons or
 * more, the period filter starts on the season the latest of them is in, so every per-game chart and list starts at
 * that season's size. Only on arrival, and only when the address names no period (?from=all keeps 全部) and nothing
 * has been picked; 全部 is one tap away in the filter bar. The day it starts on is the store's `seasonFrom`, which is
 * also what 重設 goes back to and what the filter count measures against.
 */
export function useSeasonDefault() {
  const base = useDataStore((s) => s.base)
  const demo = useDataStore((s) => s.demo)
  const setFilters = useDataStore((s) => s.setFilters)
  const setSeasonFrom = useDataStore((s) => s.setSeasonFrom)
  const [params] = useSearchParams()
  const applied = useRef(false)
  const seasonFrom = useMemo(() => {
    const dates = effectiveDataset(base, demo).games.filter((g) => g.status !== 'scheduled' && !isPracticeId(g.id) && g.date).map((g) => g.date)
    if (!spansSeasons(dates)) return ''
    const last = dates.reduce((m, d) => (d > m ? d : m), '')
    return seasonRange(seasonOfDate(last)).from
  }, [base, demo])
  useEffect(() => { setSeasonFrom(seasonFrom) }, [seasonFrom, setSeasonFrom])
  useEffect(() => {
    if (applied.current || !seasonFrom) return
    applied.current = true
    if (params.has('from') || params.has('to')) return
    const f = useDataStore.getState().filters
    if (f.from || f.to) return
    setFilters({ from: seasonFrom })
  }, [seasonFrom, params, setFilters])
}

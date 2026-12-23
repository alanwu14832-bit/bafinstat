import { useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { statLink } from '../data/statLinks'
import { hintFor, otherNames } from '../data/glossary'
import { useAccess } from '../hooks/useAccess'
import { findNavItem } from '../components/layout/nav'
import { PageHeader } from '../components/layout/PageHeader'
import { Tabs } from '../components/ui/Tabs'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { EmptyState } from '../components/ui/EmptyState'
import dictionary from '../data/seed/stat_dictionary.json'

const GROUPS = ['全部', '打擊', '打擊過程', '投球', '守備', '球隊'] as const
type Group = (typeof GROUPS)[number]
interface Row { key: string; zh: string; en: string; group: string; formula: string }
interface Term extends Row { name: string; text: string; find: string }

/**
 * 2026-12-22: an entry reads as the tables do: the column's own name, and the plain sentence its hint gives there. The maker's marks
 * (新增, P0–P3, notes on the old workbook) stay in the file, which the Excel's 數據字典 sheet is made from.
 */
const NAMES: Record<string, string> = {
  RISP_AVG: 'RISP AVG', 'FirstPitchSwing%': '首球揮棒%', 'FStrike%': 'F-Strike%', XBTout: '擴張被殺', '123INN': '三上三下', '13P%': '13球內局%', 'BBS%': '保送得分%', 'LOO%': '首打者出局%',
  'pBABIP-GB': 'BABIP 滾地', 'pBABIP-LD': 'BABIP 平飛', 'pBABIP-FB': 'BABIP 飛球', 'pCent%': 'Center%', OppAVG: '被打擊率', OppOBP: '被上壘率', fG: 'G', cSB: '被盜', cCS: '阻殺',
  HitStreak: '連續安打', OBStreak: '連續上壘', ScorelessIP: '連續無失分', QualPA: '規定打席', QualIP: '規定局數', WinPct: '勝率', RunDiff: '得失分差', LOB: '殘壘', WE: '獲勝機率',
}
const nameOf = (key: string) => NAMES[key] ?? (/^p[A-Z]/.test(key) ? key.slice(1) : key)
/** names on the site the file has no entry for */
const EXTRA: Row[] = [
  { key: 'Center%', zh: '中間方向率', en: 'Center Percentage', group: '打擊過程', formula: '打向中間 ÷ 有記落點的擊球' },
  { key: 'K-BB%', zh: '三振率減保送率', en: 'Strikeout minus Walk Percentage', group: '投球', formula: 'K% − BB%' },
  { key: 'PR', zh: '隊內百分位', en: 'Percentile Rank', group: '球隊', formula: '' },
]
/** what people type for it that is no name of ours: 四死 is two entries */
const ALSO: Record<string, string> = { BB: '四死球 保送', HBP: '四死球 死球', pBB: '四死球 保送', pHBP: '四死球 死球', PR: '百分位', WHIP: '被上壘', SO: 'K' }

/** The arithmetic, not the workbook's bookkeeping (「得分欄加總」, 「打擊結果 = 三安」): the explanation above says those. */
function shown(formula: string): string {
  if (!/[÷×−+≥]/.test(formula) || /結果代碼|欄/.test(formula)) return ''
  // (up to the first ； outside brackets: the rest is notes; a list of two rules, 規定打席, is kept whole)
  if (/^隊內：/.test(formula)) return formula
  let depth = 0
  for (let i = 0; i < formula.length; i++) {
    if ('（('.includes(formula[i])) depth++
    else if ('）)'.includes(formula[i])) depth--
    else if (formula[i] === '；' && depth <= 0) return formula.slice(0, i)
  }
  return formula
}
const TERMS: Term[] = [...(dictionary as Row[]), ...EXTRA].map((t) => {
  const name = nameOf(t.key), hint = hintFor(t.key), formula = shown(t.formula)
  return { ...t, name, formula, text: hint?.text ?? '', find: [name, t.key, t.zh, t.en, formula, hint?.title, hint?.text, ...otherNames(t.key), ALSO[t.key]].join(' ').toLowerCase() }
})

export function DictionaryPage() {
  const [group, setGroup] = useState<Group>('全部')
  const [q, setQ] = useState('')
  const { level } = useAccess()
  const rows = useMemo(() => {
    const word = q.trim().toLowerCase()
    return TERMS.filter((t) => (group === '全部' || t.group === group) && (!word || t.find.includes(word)))
  }, [group, q])
  const counts = useMemo(() => Object.fromEntries(GROUPS.map((g) => [g, TERMS.filter((t) => g === '全部' || t.group === g).length])), [])
  // Keep terms grouped when showing everything, so the list reads like a reference.
  const sections = useMemo(() => {
    const order = GROUPS.slice(1) as readonly string[]
    const map = new Map<string, Term[]>()
    for (const t of rows) { if (!map.has(t.group)) map.set(t.group, []); map.get(t.group)!.push(t) }
    return [...map.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
  }, [rows])
  // 「看排行」 only where this reader may go: on the 校隊's and 霸龍's sites the stats pages ask for an account
  const linkOf = (key: string) => { const to = statLink(key); return to && (findNavItem(to.split('?')[0])?.level ?? 0) <= level ? to : null }

  return (
    <>
      <PageHeader title="數據字典" />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs size="sm" aria-label="類別" value={group} onChange={setGroup} items={GROUPS.map((g) => ({ value: g, label: g, count: counts[g] }))} />
        <Input icon={<Search />} value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋指標、說明" aria-label="搜尋" className="w-[240px]" size="sm" />
        <span className="text-xs text-muted ml-auto tnum">{rows.length} 項</span>
      </div>
      <Card flush>
        {rows.length === 0 ? (
          <EmptyState title="沒有符合的指標" description="換個關鍵字或類別試試。" compact />
        ) : (
          sections.map(([g, terms]) => (
            <section key={g}>
              <div className="px-5 h-9 flex items-center bg-surface-2/60 border-b border-border text-[12px] font-medium text-ink-2 sticky top-0 z-[1]">{g}<span className="text-muted ml-2 tnum">{terms.length}</span></div>
              <ul className="divide-y divide-[var(--border)]">
                {terms.map((t) => {
                  const to = linkOf(t.key)
                  return (
                    <li key={t.key} className="px-5 py-3.5 grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[150px_minmax(0,1fr)_auto] gap-x-6 gap-y-1.5 items-start">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold text-ink tnum">{t.name}</div>
                        {t.zh !== t.name && <div className="text-[12px] text-ink-2 mt-0.5">{t.zh}</div>}
                      </div>
                      <div className="min-w-0 max-md:order-3 max-md:col-span-2">
                        {t.text && <p className="text-[13px] text-ink-2 leading-relaxed">{t.text}</p>}
                        {t.formula && <code className="block mt-1.5 text-[12px] text-ink-2 font-mono bg-surface-2 rounded-[6px] px-2.5 py-1.5 break-words whitespace-pre-wrap">{t.formula}</code>}
                        <div className="text-[12px] text-muted mt-1.5">{t.en}</div>
                      </div>
                      {to && (
                        <Link to={to} aria-label={`看 ${t.name} 排行`}
                          className="tap-44 press group inline-flex items-center gap-0.5 h-8 pointer-fine:h-6 px-2 -mx-1 rounded-[6px] text-[12px] font-medium text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors motion-reduce:transition-none">
                          看排行<ChevronRight aria-hidden className="size-3.5 transition-[translate] duration-[var(--dur-base)] group-hover:translate-x-0.5" />
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))
        )}
      </Card>
    </>
  )
}

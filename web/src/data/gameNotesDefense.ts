/**
 * 比賽附註's defence, in the detail a coach asks for (2026-12-22): each fielder's errors with the position he made them at,
 * and the runs that were not earned. Laid over data/gameNotes' sections, from the same game's rows.
 */
import type { NoteLine, NoteSection } from './gameNotes'
import type { FieldingLine, PitchingPA } from './types'

/** 「張繼多（2B）4」, 「王廷宇（3B／SS）2」: most errors first. */
export function fielderErrors(fielding: Array<Pick<FieldingLine, 'player' | 'pos' | 'e'>>): string {
  const by = new Map<string, { e: number; pos: string[] }>()
  for (const f of fielding) {
    if (!f.player || !(f.e > 0)) continue
    const x = by.get(f.player) ?? { e: 0, pos: [] }
    x.e += f.e
    if (f.pos && !x.pos.includes(f.pos)) x.pos.push(f.pos)
    by.set(f.player, x)
  }
  return [...by.entries()].sort((a, b) => b[1].e - a[1].e)
    .map(([name, x]) => `${name}${x.pos.length ? `（${x.pos.join('／')}）` : ''}${x.e > 1 ? `${x.pos.length ? '' : ' '}${x.e}` : ''}`).join('、')
}

/** 「9（失分 10、自責分 1）」, or null when every run was earned. */
export function unearnedNote(pitching: Array<Pick<PitchingPA, 'code'>>): NoteLine | null {
  const er = pitching.filter((p) => p.code === 'ER').length, un = pitching.filter((p) => p.code === 'R').length
  return un ? { label: '非自責分', text: `${un}（失分 ${un + er}、自責分 ${er}）` } : null
}

export function withDefenseDetail(sections: NoteSection[], fielding: FieldingLine[], pitching: PitchingPA[]): NoteSection[] {
  const errors = fielderErrors(fielding), unearned = unearnedNote(pitching)
  if (!errors && !unearned) return sections
  const rest = (sections.find((s) => s.title === '守備')?.lines ?? []).filter((l) => l.label !== '失誤')
  const defense: NoteSection = { title: '守備', lines: [...(errors ? [{ label: '失誤', text: errors }] : []), ...(unearned ? [unearned] : []), ...rest] }
  // (a game with unearned runs and nothing else in 守備 has no such section yet: it comes before 投球)
  if (sections.some((s) => s.title === '守備')) return sections.map((s) => (s.title === '守備' ? defense : s))
  const at = sections.findIndex((s) => s.title === '投球' || s.title === '比賽')
  return at < 0 ? [...sections, defense] : [...sections.slice(0, at), defense, ...sections.slice(at)]
}

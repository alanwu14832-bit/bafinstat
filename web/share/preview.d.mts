export interface PreviewDb { url: string; key: string }
export interface PreviewGame {
  game: { id: string; date: string; time?: string | null; tournament: string; opponent: string; home_away: string; venue?: string | null; status?: string | null; intra?: string | null }
  bat: Array<{ run: number | null; result: string }>
  pit: Array<{ code: string | null; result: string }>
  draft: { updated_at: string; finished?: string | null; practice?: string | null; suspended?: string | null } | null
}
export function isPreviewFetcher(userAgent: string | null | undefined): boolean
export function gameIdOf(address: string | URL): string | null
export function readGame(db: PreviewDb, id: string, fetcher?: typeof fetch, timeout?: number): Promise<PreviewGame | null>
export function gamePreview(team: string, found: PreviewGame, now?: number): { title: string; description: string }
export function fillTags(html: string, tags: { title: string; description: string }): string
export function teamOf(html: string): string
export function previewPage(html: string, address: string | URL, db: PreviewDb | null | undefined, fetcher?: typeof fetch): Promise<string>

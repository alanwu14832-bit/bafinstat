/**
 * Every face a 限動 card may be set in (2026-12-13, the user: 「我想把很多字體加進來，讓我以後有更多選擇」, and of the 王漢宗
 * faces 「都加進來」). The card's rule stays: one face for 英文數字 and one for 中文 on the whole card.
 *
 * Where they come from:
 * - Google Fonts (`google`): free, every one OFL. Chinese ones come in slices, so a card asks only for the characters it shows.
 *   Each Chinese face here was checked (2026-12-13) against every player name on the three sites and the common baseball
 *   words: the Taiwan ones draw all of them; the Japanese ones (`sparse`) miss a few, and then the card's Chinese is set in
 *   the serif (`cardFace`), never half and half. Simplified Chinese faces were left out (a third of the names missing).
 * - Files (`file`): the 王漢宗 free fonts (GPL v2), served from a small public repo through jsDelivr (`FONT_FILES`). The
 *   魏碑 in the public backup is the simplified one (it draws 臺灣擊 as 台湾击), so there is none.
 * - The device or the page (`system`): 黑體 and Barlow, already there.
 *
 * Ids already stored on devices (figure / sans / serif / brush / condensed, sans / serif / brush) keep their meaning.
 */
import { TEAM } from '../config/team'

export type FontScript = 'latin' | 'cjk'
export type FontGroup = 'basic' | 'sport' | 'hand' | 'cute' | 'brush' | 'classic'
export const GROUP_LABEL: Record<FontGroup, string> = { basic: '基本', sport: '運動標題', hand: '手寫', cute: '可愛', brush: '書法', classic: '復古' }
export const GROUP_ORDER: FontGroup[] = ['basic', 'sport', 'hand', 'cute', 'brush', 'classic']

export interface CardFont {
  id: string
  script: FontScript
  /** what the reader picks it by */
  label: string
  group: FontGroup
  /** the CSS family list (the first name is the face itself) */
  family: string
  /** the weight the card's heavy text (the name, the big numbers) is set in: the face's own heaviest */
  bold: number
  /** Google Fonts' family spec for css2 (`Name:wght@400;900`) */
  google?: string
  /** a file in the font repo */
  file?: string
  /** only where the poster templates are (`TEAM.storyPosters`): 顏楷 and Knewave go with them */
  posters?: boolean
  /** may lack a character on a card: checked, and the card's Chinese falls back to the serif */
  sparse?: boolean
}

/**
 * The public repo the 王漢宗 files are read from, pinned to one commit (`cdn.jsdelivr.net/gh/<owner>/<repo>@<commit>/`),
 * or '' while there is none: the file faces are then not offered (顏楷 keeps its own address, `YANKAI_URL`).
 */
export const FONT_FILES = ''

const SERIF_TC = '"Noto Serif TC", "Songti TC", "PMingLiU"'
export const CARD_FONTS: CardFont[] = [
  // ---- 英文數字
  { id: 'figure', script: 'latin', label: '運動數字', group: 'basic', family: '"Barlow Semi Condensed"', bold: 700 },
  { id: 'sans', script: 'latin', label: '黑體', group: 'basic', family: '"Inter", "SF Pro Display", "Helvetica Neue", Arial', bold: 700 },
  { id: 'serif', script: 'latin', label: '明體', group: 'classic', family: '"Playfair Display"', bold: 700, google: 'Playfair+Display:wght@700;900' },
  { id: 'condensed', script: 'latin', label: '窄體', group: 'sport', family: '"Anton"', bold: 400, google: 'Anton' },
  { id: 'graduate', script: 'latin', label: '校隊球衣', group: 'sport', family: '"Graduate"', bold: 400, google: 'Graduate' },
  { id: 'bebas', script: 'latin', label: '瘦長標題', group: 'sport', family: '"Bebas Neue"', bold: 400, google: 'Bebas+Neue' },
  { id: 'oswald', script: 'latin', label: '窄黑', group: 'sport', family: '"Oswald"', bold: 700, google: 'Oswald:wght@700' },
  { id: 'teko', script: 'latin', label: '計分板', group: 'sport', family: '"Teko"', bold: 600, google: 'Teko:wght@600' },
  { id: 'bungee', script: 'latin', label: '招牌字', group: 'sport', family: '"Bungee"', bold: 400, google: 'Bungee' },
  { id: 'alfa', script: 'latin', label: '粗襯線', group: 'classic', family: '"Alfa Slab One"', bold: 400, google: 'Alfa+Slab+One' },
  { id: 'marker', script: 'latin', label: '簽名筆', group: 'hand', family: '"Permanent Marker"', bold: 400, google: 'Permanent+Marker' },
  { id: 'bangers', script: 'latin', label: '漫畫', group: 'cute', family: '"Bangers"', bold: 400, google: 'Bangers' },
  { id: 'brush', script: 'latin', label: '毛筆', group: 'brush', family: '"Knewave"', bold: 400, google: 'Knewave', posters: true },
  // ---- 中文
  { id: 'sans', script: 'cjk', label: '黑體', group: 'basic', family: '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei"', bold: 900 },
  { id: 'serif', script: 'cjk', label: '明體', group: 'basic', family: SERIF_TC, bold: 900, google: 'Noto+Serif+TC:wght@700;900' },
  { id: 'hei', script: 'cjk', label: '粗黑體', group: 'sport', family: '"Chiron Hei HK"', bold: 900, google: 'Chiron+Hei+HK:wght@400;900', sparse: true },
  { id: 'dela', script: 'cjk', label: '粗黑標題', group: 'sport', family: '"Dela Gothic One"', bold: 400, google: 'Dela+Gothic+One', sparse: true },
  { id: 'kantan', script: 'cjk', label: '勘亭流', group: 'sport', family: '"HanWang KanTan"', bold: 400, file: 'HanWangKanTan.woff2', sparse: true },
  { id: 'zonyi', script: 'cjk', label: '綜藝體', group: 'sport', family: '"HanWang ZonYi"', bold: 400, file: 'HanWangZonYi.woff2', sparse: true },
  { id: 'wenkai', script: 'cjk', label: '文楷', group: 'hand', family: '"LXGW WenKai TC"', bold: 700, google: 'LXGW+WenKai+TC:wght@400;700', sparse: true },
  { id: 'iansui', script: 'cjk', label: '芫荽', group: 'hand', family: '"Iansui"', bold: 400, google: 'Iansui', sparse: true },
  { id: 'gothicmarker', script: 'cjk', label: '麥克筆', group: 'hand', family: '"LXGW Marker Gothic"', bold: 400, google: 'LXGW+Marker+Gothic', sparse: true },
  { id: 'klee', script: 'cjk', label: '鉛筆', group: 'hand', family: '"Klee One"', bold: 600, google: 'Klee+One:wght@600', sparse: true },
  { id: 'huninn', script: 'cjk', label: '粉圓', group: 'cute', family: '"Huninn"', bold: 400, google: 'Huninn', sparse: true },
  { id: 'goround', script: 'cjk', label: '圓體', group: 'cute', family: '"Chiron GoRound TC"', bold: 900, google: 'Chiron+GoRound+TC:wght@400;900', sparse: true },
  { id: 'mochiy', script: 'cjk', label: '圓胖', group: 'cute', family: '"Mochiy Pop One"', bold: 400, google: 'Mochiy+Pop+One', sparse: true },
  { id: 'brush', script: 'cjk', label: '顏楷', group: 'brush', family: '"HanWang YanKai"', bold: 400, file: 'HanWangYanKai.woff2', posters: true, sparse: true },
  { id: 'lisu', script: 'cjk', label: '隸書', group: 'brush', family: '"HanWang LiSu"', bold: 400, file: 'HanWangLiSu.woff2', sparse: true },
  { id: 'sung', script: 'cjk', label: '宋體', group: 'classic', family: '"Chiron Sung HK"', bold: 900, google: 'Chiron+Sung+HK:wght@400;900', sparse: true },
  { id: 'cactus', script: 'cjk', label: '古典明體', group: 'classic', family: '"Cactus Classical Serif"', bold: 400, google: 'Cactus+Classical+Serif', sparse: true },
]

/** 顏楷's own address (kept where it was before the font repo); the other files only through FONT_FILES */
export const YANKAI_URL = 'https://cdn.jsdelivr.net/gh/alanwu14832-bit/bafinstat@aa8ca209fbbf2fabee6c85280ec877b00d009ff0/fonts/HanWangYanKai.woff2'
export function fileUrl(f: CardFont): string | null {
  if (!f.file) return null
  if (FONT_FILES) return FONT_FILES + f.file
  return f.id === 'brush' ? YANKAI_URL : null
}

const postersOn = () => !!TEAM.storyPosters
/** whether this site offers the face: the poster faces only with the posters, a file only once it has an address */
export function offered(f: CardFont): boolean {
  if (f.posters && !postersOn()) return false
  if (f.file && !fileUrl(f)) return false
  // a file face from jsDelivr: the CSP allows it where the posters are, or once the font repo is set on every site
  if (f.file && !postersOn() && !FONT_FILES) return false
  return true
}
export function fontsFor(script: FontScript): CardFont[] {
  return CARD_FONTS.filter((f) => f.script === script && offered(f))
}
export function fontById(script: FontScript, id: string): CardFont | undefined {
  return CARD_FONTS.find((f) => f.script === script && f.id === id)
}
/** whether a stored id is one this site offers */
export const isFontId = (script: FontScript, id: unknown): id is string => typeof id === 'string' && !!fontById(script, id) && offered(fontById(script, id)!)

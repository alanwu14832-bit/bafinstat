import type { CSSProperties, ReactNode } from 'react'
import { itemText, latestItem } from '../../data/broadcast'
import type { AtBat } from '../../data/atBat'
import { useFrame, type Plays } from '../../hooks/usePlays'
import type { BoardSize } from './boardSize'
import { ScoreBoard, type BoardTeam } from './ScoreBoard'

/**
 * The board of 即時比分 with the play that is on: the only part of the page that is drawn again at every frame. `alone`: the photo card
 * says who and what, so the last line says who came home.
 */
export function PlayedBoard({ plays, alone, s, teams, head, bases, side, children, className, style }: {
  plays: Plays; alone: boolean; s: BoardSize; teams: readonly [BoardTeam, BoardTeam]; head: ReactNode; bases: AtBat['bases']; side?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties
}) {
  const f = useFrame(plays, alone), latest = latestItem(plays.shown.feed)
  return <ScoreBoard s={s} f={f} teams={teams} head={head} side={side} bases={`壘上 ${bases}`} last={latest ? itemText(latest) : '比賽開始'} className={className} style={style}>{children}</ScoreBoard>
}

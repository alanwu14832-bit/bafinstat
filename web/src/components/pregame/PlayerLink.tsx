import { Link } from 'react-router-dom'
import { NameCell } from '../ui/FigureTable'

/** One of our players by name, the way to his page. (The name is cut in a box of its own: a finger's 44 px stand round the link.) */
export const PlayerLink = ({ name, pitching }: { name: string; pitching?: boolean }) => (
  <Link to={`/players?player=${encodeURIComponent(name)}${pitching ? '&tab=pitching' : ''}`} className="tap-44 group/name min-w-0 inline-flex">
    <span className="min-w-0 truncate group-hover/name:underline underline-offset-4 decoration-1"><NameCell name={name} /></span>
  </Link>
)

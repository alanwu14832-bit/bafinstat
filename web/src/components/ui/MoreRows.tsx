import { ChevronDown } from 'lucide-react'

/** 還有 N 人: the last row of a list that shows its first ones, as tall as they are; a press shows them all. */
export const MoreRows = ({ n, unit, onClick }: { n: number; unit: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="w-full h-[42px] p-0 flex items-center gap-1 bg-transparent border-t border-border-strong text-left text-[14px] text-ink-2 cursor-pointer hover:text-ink">
    <span>還有 <span className="figure">{n}</span> {unit}</span><ChevronDown aria-hidden className="size-4" />
  </button>
)

import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from './Card'
import { StatHint } from './StatHint'
import { cx } from '../../lib/format'

export interface NumberCell { label: string; value: string; /** 場, 局: small beside the figure */ unit?: string; note?: string; /** where it leads: the ranking of it with him marked, the game it was made in */ to?: string; /** what is there, for a screen reader (全隊排行) */ opens?: string }

/**
 * 數據: his numbers as one card (2026-12-24, they were nine and twelve tiles): the figure, its name, what it is made of. Each leads
 * to the team's ranking of it; resting on the name (or the keyboard on the cell) says what it means.
 */
export function PlayerNumbersCard({ id, cells, rule, columns }: { id?: string; cells: NumberCell[]; /** 「規定打席 15・已達」 */ rule: string; columns: string }) {
  return (
    <Card id={id} title="數據" bodyClassName="@container" action={<span className="text-[14px] text-ink-2 sm:py-1.5">{rule}</span>}>
      <FigureCells cells={cells} columns={columns} />
    </Card>
  )
}

/** Figures side by side, a line over each: 數據, and 個人最佳 on 生涯. */
export function FigureCells({ cells, columns }: { cells: NumberCell[]; columns: string }) {
  // (the last row's own space is the card's)
  return <ul className={cx('grid gap-x-5 @2xl:gap-x-7 -mb-3.5', columns)}>{cells.map((c) => <Cell key={c.label} c={c} />)}</ul>
}

/** A note that breaks between its facts, not inside one (nor inside 「對 工海物治」). Each fact but the first brings its 「・」; at the start of
 *  a line the dot falls outside the box and is not seen. */
function Facts({ text }: { text: string }) {
  return (
    <span className="block overflow-hidden"><span className="block -ml-[1em]">
      {text.split('・').map((fact, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          <span className="relative inline-block pl-[1em]">
            {i > 0 && <span className="absolute left-0">・</span>}
            {fact.split(/ (?=對 )/).map((t, k) => <Fragment key={k}>{k > 0 && ' '}<span className="inline-block">{t}</span></Fragment>)}
          </span>
        </Fragment>
      ))}
    </span></span>
  )
}

function Cell({ c }: { c: NumberCell }) {
  const [keyed, setKeyed] = useState(false)
  return (
    <li className="relative min-w-0 border-t border-border-strong pt-2.5 pb-3.5">
      {/* (the link lies over the cell, its name above it: a tap on the name says what it means and stays here) */}
      {c.to && <Link to={c.to} aria-label={`${c.label} ${c.value}${c.unit ? ` ${c.unit}` : ''}，${c.opens ?? '全隊排行'}`} className="absolute -inset-x-2 inset-y-0 z-[1] rounded-[4px] hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]" onFocus={(e) => setKeyed(e.currentTarget.matches(':focus-visible'))} onBlur={() => setKeyed(false)} />}
      <span className="block text-[14px]"><span className="figure font-bold text-[28px] leading-[1.15]">{c.value}</span>{c.unit && <span className="ml-1">{c.unit}</span>}</span>
      <span className="relative z-[2] inline-block text-[14px] leading-[1.5]"><StatHint label={c.label} tab={!c.to} show={keyed}>{c.label}</StatHint></span>
      {c.note && <span className="block text-[14px] leading-[1.45] text-ink-2"><Facts text={c.note} /></span>}
    </li>
  )
}

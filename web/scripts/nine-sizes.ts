/**
 * 九種字級 (2026-12-24, the art direction the user picked: 「A 和 B 一起做」). The pages that wear it (components/layout/nine.ts)
 * set their type in nine sizes and no others; they used to have twenty-six, most of it under 14 px. This build step holds them
 * to it: every `font-size` in px in the stylesheet becomes `var(--nine-<size>, <what it was>)`, and index.css gives those nine
 * variables a value inside `[data-nine]` only. So a class such as text-[13px] is 14 px on those pages and 13 px on the others,
 * whatever is added later. Sizes in rem (text-xs …) are Tailwind's own variables, set in the same place in index.css.
 */
export const NINE = [12, 14, 17, 20, 28, 40, 60, 88, 136] as const

/** Which of the nine a size is set in. null: not type to read (the jersey numbers drawn huge and faint behind a page). */
export function nineOf(px: number): (typeof NINE)[number] | null {
  if (px >= 140) return null
  if (px < 12) return 12
  if (px < 16) return 14
  if (px < 19) return 17
  if (px < 24) return 20
  if (px < 34) return 28
  if (px < 50) return 40
  if (px < 74) return 60
  if (px < 112) return 88
  return 136
}

interface Declaration { value: string }

/** The PostCSS plugin (vite.config.ts, css.postcss): after Tailwind has written its classes. */
export function nineSizes() {
  return {
    postcssPlugin: 'nine-sizes',
    Declaration: {
      'font-size': (d: Declaration) => {
        const was = d.value.trim(), px = /^(\d*\.?\d+)px$/.exec(was)
        const n = px && nineOf(Number(px[1]))
        if (n) d.value = `var(--nine-${n}, ${was})`
      },
    },
  }
}

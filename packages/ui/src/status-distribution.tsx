/**
 * A status breakdown as one proportional bar with a legend that filters.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { useFormat } from "./format-provider.tsx"
import { cn } from "./lib/cn.ts"
import { statusColor, type StatusKind } from "./status.tsx"

/**
 * A proportional bar with a keyboard-accessible filter legend.
 * @stability unstable
 * @category status
 * @since 0.0.1
 */
export function StatusDistribution({ label, items, selected, toggle, level = 3 }: {
  readonly label: string
  /** The label's heading level in the page outline. */
  readonly level?: 2 | 3 | 4
  /** Each status. `label` is the legend text; without one the legend humanizes `name`. */
  readonly items: ReadonlyArray<
    { readonly name: string; readonly label?: string; readonly kind: StatusKind; readonly count: number }
  >
  readonly selected: ReadonlyArray<string>
  readonly toggle: (name: string) => void
}) {
  const format = useFormat()
  const [highlight, setHighlight] = useState("")
  const total = items.reduce((sum, item) => sum + item.count, 0)
  const Heading = `h${level}` as const

  if (!total) return null

  return (
    <section aria-label={label} className="rounded-xl border border-hairline bg-panel/40 px-4 pt-3 pb-2">
      <div className="flex items-baseline gap-2">
        <Heading className="font-medium">{label}</Heading>
        <span className="text-xs tabular-nums text-fg-muted">{format.number(total)} total</span>
      </div>
      <div aria-hidden="true" className="my-3 flex gap-0.5 overflow-hidden rounded-md h-3">
        {items.map(({ name, kind, count }) => (
          <span
            key={name}
            style={{ flex: count, background: statusColor(kind) }}
            className={cn(
              "rounded-[2px] transition-opacity",
              (highlight ? highlight !== name : selected.length && !selected.includes(name)) && "opacity-35"
            )}
          />
        ))}
      </div>
      <div className="-mx-2 flex flex-wrap gap-x-3 gap-y-1">
        {items.map(({ name, label, kind, count }) => (
          <button
            type="button"
            key={name}
            aria-pressed={selected.includes(name)}
            onPointerEnter={() => setHighlight(name)}
            onPointerLeave={() => setHighlight("")}
            onFocus={() => setHighlight(name)}
            onBlur={() => setHighlight("")}
            onClick={() => toggle(name)}
            className="focus-ring flex items-center gap-2 rounded-md px-2 h-7 text-xs tabular-nums hover:bg-hover aria-pressed:bg-selected"
          >
            <span className="size-2 rounded-sm" style={{ background: statusColor(kind) }} />
            <span className="first-letter:uppercase">{label ?? name.replaceAll("_", " ")}</span>
            <strong className="font-medium">{format.number(count)}</strong>
            <span className="text-fg-muted">{format.percent(count / total)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

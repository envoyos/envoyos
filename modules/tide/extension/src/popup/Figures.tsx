import { Figure } from "@envoyos/tide-ui/tide/figure"
import type { Counts } from "../shared/Counts.ts"

const TILES: ReadonlyArray<{ readonly key: keyof Counts; readonly label: string }> = [
  { key: "people", label: "People" },
  { key: "articles", label: "Articles" },
  { key: "media", label: "Media" },
  { key: "seen", label: "On screen" },
  { key: "timelines", label: "Feed pages" },
  { key: "searches", label: "Searches" },
  { key: "notifications", label: "Notifications" },
  { key: "analytics", label: "Analytics" }
]

// Exact digits roll better than 4.8K; past ten thousand the compact form keeps the tiles steady.
const compact = (value: number) => value >= 10_000

/** Today's counts: posts large, the rest in a grid, each rolling to its new value. */
export function Figures({ counts }: { readonly counts: Counts }) {
  return (
    <section aria-label="Captured today" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-[13px] text-fg-muted">Posts today</span>
          <Figure
            value={counts.posts}
            compact={compact(counts.posts)}
            className="font-display text-[40px] leading-[44px] font-semibold tracking-[-0.03em]"
          />
        </div>
        <span className="pb-1.5 text-[13px] text-fg-muted">
          <Figure value={counts.records} compact={compact(counts.records)} className="font-medium text-fg" /> records
        </span>
      </div>
      <dl className="grid grid-cols-4 gap-px overflow-hidden rounded-lg bg-border shadow-hairline">
        {TILES.map(({ key, label }) => (
          <div key={key} className="flex min-w-0 flex-col gap-0.5 bg-bg-2 px-2.5 py-2">
            <dt className="truncate text-[11px] leading-4 text-fg-muted">{label}</dt>
            <dd>
              <Figure value={counts[key]} compact={compact(counts[key])} className="text-[17px] font-semibold" />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

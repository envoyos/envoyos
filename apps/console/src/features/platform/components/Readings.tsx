/**
 * Labelled values for host diagnostics, backups and installation reviews.
 * @stability unstable
 * @since 0.0.1
 */
import type { ReactNode } from "react"

/**
 * Lists label and value pairs as a description list.
 * @internal
 */
export function Readings({ items }: { items: ReadonlyArray<readonly [string, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,144px),1fr))] gap-x-5 gap-y-3 py-2 text-xs">
      {items.map(([label, value]) =>
        value === null || value === undefined ? null : (
          <div key={label} className="grid min-w-0 content-start gap-1">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="font-medium tabular-nums text-fg wrap-anywhere">{value}</dd>
          </div>
        )
      )}
    </dl>
  )
}

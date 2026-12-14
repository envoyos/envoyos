import { RowActions } from "../features/intelligence/components/RowActions.tsx"
import { useScreen } from "../hooks/useScreen.ts"
import { display, keyOf, title } from "../lib/records.ts"
import { SampleStatus } from "./RecordLinks.tsx"

/** @stability unstable */
export function StatGrid({ items: readings }: { items?: ReturnType<typeof useScreen>["rows"] }) {
  const { rows: all, name } = useScreen()
  const rows = readings ?? all
  const items = rows.filter((row) => row.name !== "Last sample")
  if (!items.length) {
    return <p role="status" className="p-5 text-fg-muted">No {name.toLowerCase()} readings available</p>
  }
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,156px),1fr))] @min-[560px]:grid-cols-[repeat(auto-fit,minmax(min(100%,214px),1fr))] gap-3 px-3 py-4 @min-[720px]:px-[22px]">
      {items.map((row) => {
        const label = title(row).replaceAll("_", " ").replace(/([a-z])([A-Z][a-z])/g, "$1 $2")
        const value = row.value ?? row.values
        return (
          <div key={keyOf(row)} data-surface="card" className="rounded-lg bg-panel p-4 min-w-0">
            <dt className="flex min-h-6 wrap-anywhere items-center justify-between gap-2 text-xs text-fg-muted">
              {label[0]?.toUpperCase() + label.slice(1)}
              {row.freshness !== undefined ? <SampleStatus row={row} /> : <RowActions row={row} />}
            </dt>
            <dd className="mt-2 wrap-anywhere text-xl tracking-tight font-medium tabular-nums">
              {row.freshness === "unavailable" ? "—" : display(String(row.name), value)}
            </dd>
            {row.freshness !== "unavailable" && typeof row.exactValue === "string" && (
              <dd className="mt-1 text-xs text-fg-muted tabular-nums">{row.exactValue}</dd>
            )}
          </div>
        )
      })}
    </dl>
  )
}

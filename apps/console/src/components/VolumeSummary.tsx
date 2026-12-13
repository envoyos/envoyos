import { useScreen } from "../hooks/useScreen.ts"
import { bytes } from "../lib/collection.ts"
import { display, title } from "../lib/records.ts"
/** @stability unstable */
export function VolumeSummary() {
  const { rows } = useScreen()
  const metric = "bytes"
  const total = rows.reduce((sum, row) => sum + (typeof row[metric] === "number" ? row[metric] : 0), 0)
  const colors = ["bg-accent-solid", "bg-teal-500", "bg-sky-500", "bg-amber-500", "bg-rose-500"]

  return (
    <section className="px-3 @min-[720px]:px-[22px] pt-4">
      {total > 0 && (
        <div data-surface="card" className="mb-2 rounded-lg bg-panel p-5">
          <div className="text-xs text-fg-muted">
            Storage across {rows.length} listed {rows.length === 1 ? "item" : "items"}
          </div>
          <strong className="block mt-1 mb-4 text-2xl tracking-tight tabular-nums font-medium">
            {bytes(total)}
          </strong>
          <div className="flex h-3 overflow-hidden rounded-md">
            {rows.map((row, index) =>
              typeof row[metric] === "number" && (
                <div
                  key={index}
                  title={title(row) + " " + display(metric, row[metric])}
                  className={colors[index % colors.length]}
                  style={{ width: 100 * row[metric] / total + "%" }}
                />
              )
            )}
          </div>
          <ul className="mt-4 grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,170px),1fr))]">
            {rows.filter((row) => Number(row.bytes) > 0).slice(0, 8).map((row) => (
              <li key={rows.indexOf(row)} className="flex items-center gap-2 text-xs">
                <span className={"size-2 shrink-0 rounded-sm " + colors[rows.indexOf(row) % colors.length]} />
                <span className="truncate text-fg-muted">{title(row)}</span>
                <span className="shrink-0 tabular-nums">{bytes(Number(row.bytes))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

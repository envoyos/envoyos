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
    <section className="px-3 @min-[640px]:px-6 pt-2">
      {total > 0 && (
        <div data-surface="card" className="mb-5 rounded-lg bg-panel p-5">
          <div className="text-xs text-fg-muted">
            Size of listed items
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
        </div>
      )}
    </section>
  )
}

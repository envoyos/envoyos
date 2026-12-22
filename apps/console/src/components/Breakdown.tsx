/**
 * Proportions within a single loaded collection.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"

/**
 * Keep empty or incomplete measurements out of the chart.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Breakdown({ label, groups }: { label: string; groups: ReadonlyArray<readonly [string, number]> }) {
  const format = useFormat()
  const total = groups.reduce((sum, [, count]) => sum + count, 0)

  if (!total || groups.some(([, count]) => !Number.isFinite(count) || count < 0)) return null

  const colors = ["bg-accent-solid", "bg-teal-500", "bg-icon-muted", "bg-amber-500", "bg-rose-500"]

  return (
    <section data-surface="card" className="mx-3 mt-4 mb-2 rounded-xl bg-panel p-4 @min-[720px]:mx-[22px]">
      <h2 className="font-medium">{label}</h2>
      <div className="my-4 flex h-2.5 overflow-hidden rounded-sm" aria-hidden="true">
        {groups.map(([name, count], index) => (
          <span
            key={name}
            title={name + " (" + (count / total * 100).toFixed(1) + "%)"}
            className={colors[index % colors.length]}
            style={{ width: count * 100 / total + "%" }}
          />
        ))}
      </div>
      <dl className="flex flex-wrap gap-x-8 gap-y-2 text-xs">
        {groups.map(([name, count], index) => (
          <div key={name} className="flex items-center gap-2">
            <dt className="flex items-center gap-1.5 text-fg-muted">
              <span className={"size-2 rounded-sm " + colors[index % colors.length]} />
              {name}
            </dt>
            <dd className="tabular-nums font-medium">
              {format.number(count)} <span className="ml-1 text-fg-muted">{format.percent(count / total)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

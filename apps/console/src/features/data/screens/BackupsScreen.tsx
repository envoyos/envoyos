import { ResourceList } from "../../../components/ResourceList.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function BackupsScreen() {
  const { href, rows } = useScreen()
  const points = rows.filter((row) => row.section !== "Recovery").toSorted((a, b) =>
    Number(b.started) - Number(a.started)
  )
  const verified = points.find((row) => row.state === "Verified")
  const summary = rows.filter((row) => row.section === "Recovery")
  return (
    <ResourceList rows={points}>
      {summary.length > 0 && <StatGrid items={summary} />}
      <section data-surface="card" className="m-5 rounded-lg bg-panel p-5">
        <h3 className="text-xs text-fg-muted">Latest verified recovery point</h3>
        <p className="mt-1 text-lg font-medium">
          {verified ? display("started", verified.started) : "No verified backups"}
        </p>
        <div className="mt-4 flex gap-1">
          {points.toReversed().map((point) => (
            <a
              key={keyOf(point)}
              href={href("backups", keyOf(point))}
              title={display("started", point.started) + " " + String(point.state)}
              aria-label={display("started", point.started) + " " + String(point.state)}
              className={"h-6 flex-1 rounded-sm hover:opacity-75 " +
                (point.state === "Verified"
                  ? "bg-teal-500/70"
                  : point.state === "Unusable"
                  ? "bg-danger"
                  : "bg-warning")}
            />
          ))}
        </div>
      </section>
    </ResourceList>
  )
}

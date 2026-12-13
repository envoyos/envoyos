import { ResourceList } from "../../../components/ResourceList.tsx"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, keyOf, title } from "../../../lib/records.ts"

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
  return (
    <ResourceList
      render={(items) => (
        <div className="px-5">
          {items.map((row) => (
            <a
              data-record
              key={keyOf(row)}
              href={href("backups", keyOf(row))}
              className="flex flex-wrap items-center gap-4 border-b border-hairline py-3 hover:bg-hover"
            >
              <div className="min-w-0 flex-1">
                <h3 className="truncate">{String(row.target ?? row.backup ?? title(row))}</h3>
                <span className="text-xs text-fg-muted">
                  {row.section === "Recovery" ? "Recovery" : display("started", row.started)}
                </span>
              </div>
              <span className="text-xs tabular-nums">
                {row.section === "Recovery" ? display("value", row.value) : display("bytes", row.bytes)}
              </span>
              <Status row={row} />
            </a>
          ))}
        </div>
      )}
    >
      <section className="m-5 rounded-lg border border-hairline bg-panel/40 p-5">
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

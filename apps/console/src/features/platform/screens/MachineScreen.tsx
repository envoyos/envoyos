/**
 * Worker limits and execution history.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"

import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display } from "../../../lib/records.ts"

/**
 * Compare the approved ceiling with the worker's reported capacity.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachineScreen() {
  const { selected: worker, operator, view, href } = useScreen()
  const { result } = useQuery(operator.detail(view))

  if (!worker) return null

  const approved = Number(worker.capacity)
  const reported = Number(worker.advertised)
  const slots = worker.online && !worker.draining && Array.isArray(worker.capabilities) &&
      worker.capabilities.includes("image.checksum")
    ? Math.min(approved, reported)
    : 0

  return (
    <div className="grid gap-5">
      <section className="rounded-xl border border-hairline bg-panel/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Dispatch capacity</h3>
          <span className="text-xs text-fg-muted">
            {worker.heartbeat ? "Last heartbeat " + display("heartbeat", worker.heartbeat) : "No heartbeat yet"}
          </span>
        </div>
        <div className="mt-4 flex gap-1.5 empty:hidden" aria-hidden="true">
          {Array.from({ length: Math.max(approved, reported) }, (_, i) => (
            <span key={i} className={"h-2 flex-1 rounded-sm " + (i < slots ? "bg-accent-solid" : "bg-field")} />
          ))}
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3">
          {([["Eligible", slots], ["Approved", approved], ["Reported", reported]] as const).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="mt-1 text-xl tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      {result._tag === "Success" && (
        <section>
          <h3 className="mb-2 font-medium">Recent attempts</h3>
          <div className="divide-y divide-hairline rounded-lg border border-hairline">
            {!result.value.length && <p className="p-4 text-fg-muted">No attempts on this machine</p>}
            {result.value.map((item) => (
              <a
                key={String(item.run) + "/" + item.generation}
                href={href("runs", String(item.run))}
                className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-hover"
              >
                <div className="mr-auto">
                  <div>{String(item.job)}</div>
                  <time className="text-xs tabular-nums text-fg-muted">{display("started", item.started)}</time>
                </div>
                {typeof item.finished === "number" && (
                  <span className="text-xs text-fg-muted">
                    {display("durationMs", item.finished - Number(item.started))}
                  </span>
                )}
                <Status row={{ status: item.active ? "Active" : item.outcome ?? "Expired" }} />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

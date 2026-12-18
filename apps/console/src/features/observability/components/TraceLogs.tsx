import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { Skeleton } from "@envoyos/ui/skeleton"
import { Status } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, title } from "../../../lib/records.ts"

/** @stability unstable */
export function TraceLogs({ current }: { current: Entry }) {
  const { operator, view, href } = useScreen()
  const { result, refresh } = useQuery(
    operator.list({ ...view, page: "logs", id: "", before: "", trace: String(current.trace ?? view.id) })
  )
  if (result._tag === "Failure") {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-fg-muted">
        Couldn’t load logs.
        <Button size="sm" variant="secondary" onClick={refresh}>Try again</Button>
      </div>
    )
  }
  const entries = result._tag === "Success" ?
    result.value.filter((row) =>
      current.trace && row.trace === current.trace && (!row.span || row.span === current.span)
    ) :
    undefined
  return (
    <Skeleton<ReadonlyArray<Entry>>
      label="Loading logs"
      data={entries}
      sample={[{ id: "log", status: "Info", at: Date.now(), title: "Trace operation" }]}
    >
      {(logs) => (
        <div className="grid gap-2 text-xs">
          <a
            className="font-medium text-accent hover:underline"
            href={href("logs") + "&trace=" + encodeURIComponent(String(current.trace ?? view.id))}
          >
            All logs in trace ({result._tag === "Success" ? result.value.length : logs.length}) →
          </a>
          {logs.length
            ? logs.map((row) => (
              <a
                key={String(row.id)}
                href={href("logs", String(row.id)) + "&trace=" + encodeURIComponent(String(current.trace ?? view.id))}
                className="rounded-md p-2 wrap-anywhere hover:bg-hover motion-safe:transition-colors"
              >
                <span className="mb-1 flex flex-wrap items-center justify-between gap-2 text-fg-muted">
                  <Status row={row} />
                  <span className="tabular-nums">{display("at", row.at)}</span>
                </span>
                {title(row)}
              </a>
            ))
            : <span className="text-fg-muted">No logs for this span in the selected time range.</span>}
        </div>
      )}
    </Skeleton>
  )
}

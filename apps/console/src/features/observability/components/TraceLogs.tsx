import { useQuery } from "@envoyos/react/Requests"
import { useScreen } from "../../../hooks/useScreen.ts"
import { display, type Entry, state, title } from "../../../lib/records.ts"

/** @stability unstable */
export function TraceLogs({ current }: { current: Entry }) {
  const { operator, view, href } = useScreen()
  const { result, refresh } = useQuery(
    operator.list({ ...view, page: "logs", id: "", before: "", trace: String(current.trace ?? view.id) })
  )
  if (result._tag === "Failure") return <button onClick={refresh}>Retry logs</button>
  if (result._tag !== "Success") return <p>Loading logs…</p>
  const entries = result.value.filter((row) =>
    current.trace && row.trace === current.trace && (!row.span || row.span === current.span)
  )
  return (
    <div className="grid gap-2 text-xs">
      <a
        className="font-medium text-accent hover:underline"
        href={href("logs") + "&trace=" + encodeURIComponent(String(current.trace ?? view.id))}
      >
        All logs in trace ({result.value.length}) →
      </a>
      {entries.length
        ? entries.map((row) => (
          <a
            key={String(row.id)}
            href={href("logs", String(row.id)) + "&trace=" + encodeURIComponent(String(current.trace ?? view.id))}
            className="rounded-md p-2 hover:bg-hover"
          >
            <span className="block text-fg-muted">{display("at", row.at)} · {state(row)}</span>
            {title(row)}
          </a>
        ))
        : "No matching logs in this window."}
    </div>
  )
}

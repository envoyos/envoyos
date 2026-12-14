import { Button } from "@envoyos/ui/button"
import { Schema } from "effect"
import { useState } from "react"
import { display } from "../../../lib/records.ts"

const attempts = Schema.Array(Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  kind: Schema.String,
  status: Schema.String,
  startedAt: Schema.Int,
  finishedAt: Schema.NullOr(Schema.Int),
  trace: Schema.NullOr(Schema.String)
}))

function duration(ms: number) {
  if (ms < 1000) return ms + " ms"
  if (ms < 60000) return (ms / 1000).toFixed(1) + " s"
  return Math.floor(ms / 60000) + "m " + Math.floor(ms / 1000 % 60) + "s"
}

/** @internal */
export function WorkloadHistory({ runs, trace }: { runs: unknown; trace: (id: string) => string }) {
  const [failed, setFailed] = useState(false)
  const [expanded, setExpanded] = useState(false)
  if (!Schema.is(attempts)(runs) || !runs.length) return null
  const issues = runs.filter((item) => item.status === "failed" || item.status === "interrupted")
  const visible = failed ? issues : runs
  return (
    <section className="min-w-0 rounded-lg border border-hairline">
      <header className="flex flex-wrap items-center gap-3 p-4">
        <h3 className="font-medium">Background activity</h3>
        <span className="text-xs text-fg-muted">{runs.length} recent attempts</span>
        <Button
          className="ml-auto"
          variant={failed ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={failed}
          onClick={() => setFailed(!failed)}
        >
          Issues ({issues.length})
        </Button>
      </header>
      <ol className="divide-y divide-hairline border-t border-hairline text-xs">
        {(expanded ? visible : visible.slice(0, 5)).map((item) => (
          <li
            key={item.id}
            className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 @min-[680px]:grid-cols-[minmax(0,1fr)_8rem_8rem_6rem_3rem]"
          >
            <div className="grid min-w-0 gap-0.5">
              <span className="truncate font-mono" title={item.name}>{item.name}</span>
              <span className="capitalize text-fg-muted">{item.kind}</span>
            </div>
            <span className="flex items-center gap-1.5 capitalize">
              <span
                aria-hidden
                className={"size-1.5 rounded-full " +
                  (item.status === "completed" ? "bg-teal-500" : item.status === "running" ? "bg-sky" : "bg-danger")}
              />
              {item.status}
            </span>
            <time className="text-fg-muted" dateTime={new Date(item.startedAt).toISOString()}>
              {display("nextAt", item.startedAt)}
            </time>
            <span className="font-mono tabular-nums text-fg-muted">
              {item.finishedAt === null ? "In progress" : duration(item.finishedAt - item.startedAt)}
            </span>
            {item.trace && <a className="font-medium hover:underline" href={trace(item.trace)}>Trace</a>}
          </li>
        ))}
      </ol>
      {!visible.length && <p className="p-4 text-xs text-fg-muted">No failures or interruptions in recent attempts.</p>}
      {visible.length > 5 && (
        <Button className="m-2" variant="ghost" size="sm" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : "Show all " + visible.length}
        </Button>
      )}
    </section>
  )
}

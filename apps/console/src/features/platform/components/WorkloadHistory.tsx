import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { HistoryIcon } from "@envoyos/ui/icons"
import { Schema } from "effect"
import { useState } from "react"
import { StatusValue } from "../../../components/Status.tsx"
import { attemptDuration } from "../../../lib/elapsed.ts"
import { display, humanize } from "../../../lib/records.ts"

const attempts = Schema.Array(Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  status: Schema.String,
  startedAt: Schema.Int,
  finishedAt: Schema.NullOr(Schema.Int),
  trace: Schema.NullOr(Schema.String)
}))

/** @internal */
export function WorkloadHistory({ runs, trace }: { runs: unknown; trace: (id: string) => string }) {
  const [failed, setFailed] = useState(false)
  if (!Schema.is(attempts)(runs) || !runs.length) return null
  const issues = runs.filter((item) => item.status === "failed" || item.status === "interrupted")
  const visible = failed && issues.length ? issues : runs
  return (
    <Dialog>
      <DialogTrigger size="sm" variant="secondary">
        <HistoryIcon /> History
      </DialogTrigger>
      <DialogContent className="sm:w-[620px]">
        <DialogHeader>
          <DialogTitle>Job history</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <span className="text-xs text-fg-muted">
              {runs.length} recent {runs.length === 1 ? "attempt" : "attempts"}
            </span>
            {issues.length > 0 && (
              <Button
                variant={failed ? "secondary" : "ghost"}
                size="sm"
                aria-pressed={failed}
                onClick={() => setFailed(!failed)}
              >
                Issues ({issues.length})
              </Button>
            )}
          </div>
          <ol className="divide-y divide-hairline">
            {visible.map((item) => (
              <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-3">
                <span className="truncate font-medium" title={item.name}>{humanize(item.name)}</span>
                <StatusValue name={item.status} />
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted tabular-nums">
                  <time dateTime={new Date(item.startedAt).toISOString()}>{display("startedAt", item.startedAt)}</time>
                  {item.finishedAt !== null && <span>{attemptDuration(item.finishedAt - item.startedAt)}</span>}
                </div>
                {item.trace && (
                  <a
                    className="focus-ring justify-self-end text-xs hover:underline"
                    aria-label={"View trace for " + humanize(item.name)}
                    href={trace(item.trace)}
                  >
                    View trace
                  </a>
                )}
              </li>
            ))}
          </ol>
        </DialogBody>
      </DialogContent>
    </Dialog>
  )
}

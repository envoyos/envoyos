/**
 * Recent background job attempts.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@envoyos/ui/dialog"
import { useFormat } from "@envoyos/ui/format-provider"
import { HistoryIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { StatusValue } from "../../../components/Status.tsx"
import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"
import type { Workload } from "../model/workload.ts"

/**
 * The recent job attempts of one app, with an issues filter.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkloadHistory({ runs, trace }: { runs: Workload["runs"]; trace: (id: string) => string }) {
  const format = useFormat()
  const [failed, setFailed] = useState(false)
  if (!runs.length) return null

  const issues = runs.filter((item) => item.status === "failed" || item.status === "timed_out")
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
                  <time dateTime={new Date(item.startedAt).toISOString()}>
                    {display("startedAt", item.startedAt, format)}
                  </time>
                  {item.finishedAt !== null && <span>{format.duration(item.finishedAt - item.startedAt)}</span>}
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

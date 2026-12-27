/**
 * A short list of runs or schedules inside a detail page.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { useState } from "react"

import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { keyOf, state } from "../../../lib/displayRecord.ts"
import { display } from "../../../lib/displayValue.ts"
import { recurrence } from "../model/recurrence.ts"

/**
 * The fields a row of this list reads. Runs, schedules and schedule occurrences all fit.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ExecutionRow = {
  readonly id?: unknown
  readonly run?: unknown
  readonly app?: unknown
  readonly status?: unknown
  readonly paused?: unknown
  readonly deleted?: unknown
  readonly nextAt?: unknown
  readonly rule?: unknown
  readonly timezone?: unknown
  readonly submittedAt?: unknown
  readonly created?: unknown
  readonly updated?: unknown
}

/**
 * Six rows, then a toggle to show the rest. Each row links to its run or schedule. `app` is the open record's app,
 * so a row from the same app does not repeat it.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionRows({ rows, kind, app }: {
  rows: ReadonlyArray<ExecutionRow>
  kind: "runs" | "schedules"
  app?: string | undefined
}) {
  const format = useFormat()
  const { href } = useScreen()
  const [expanded, setExpanded] = useState(false)
  const schedule = kind === "schedules"

  return (
    <ul className="divide-y divide-hairline">
      {(expanded ? rows : rows.slice(0, 6)).map((row, index) => {
        const id = typeof row.run === "string" ? row.run : keyOf(row)
        const at = schedule ? row.nextAt : row.submittedAt ?? row.created ?? row.updated

        return (
          <li key={id || index} className="relative flex min-h-10 items-center gap-3 px-4 py-2 hover:bg-hover">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5">
              <StatusValue name={state(row) || (schedule ? "" : "Submitted")} />
              {schedule && <span className="font-medium">{recurrence(row, format)}</span>}
              {typeof row.app === "string" && row.app !== app && <AppLink app={row.app} />}
              {typeof at === "number" && !(schedule && (row.paused || row.deleted)) && (
                <time
                  className="ml-auto text-xs tabular-nums text-fg-muted"
                  title={format.dateTime(at, { seconds: true })}
                >
                  {schedule && "Next run "}
                  {display("at", at, format)}
                </time>
              )}
            </div>
            {id && (
              <a
                className="focus-ring text-icon-muted after:absolute after:inset-0 hover:text-fg"
                href={href(kind, id)}
              >
                <span className="sr-only">{schedule ? "View schedule" : "View run"} {id}</span>
                <ChevronRightIcon size={14} />
              </a>
            )}
          </li>
        )
      })}
      {rows.length > 6 && (
        <li className="px-2 py-1.5">
          <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show fewer" : "Show all " + rows.length}
          </Button>
        </li>
      )}
    </ul>
  )
}

import { Button } from "@envoyos/ui/button"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { useState } from "react"
import { AppLink } from "../../../components/RecordLinks.tsx"
import { StatusValue } from "../../../components/Status.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { raw } from "../../../lib/collection.ts"
import { display, type Entry, keyOf, state } from "../../../lib/records.ts"

/** @internal */
export function ExecutionRows({ rows, page }: { rows: ReadonlyArray<Entry>; page: "runs" | "schedules" }) {
  const { href, selected } = useScreen()
  const [expanded, setExpanded] = useState(false)
  const schedule = page === "schedules"
  return (
    <ul className="divide-y divide-hairline">
      {(expanded ? rows : rows.slice(0, 6)).map((row, index) => {
        const id = typeof row.run === "string" ? row.run : keyOf(row)
        const at = schedule ? row.nextAt : row.submittedAt ?? row.created ?? row.updated
        return (
          <li key={id || index} className="relative flex items-center gap-3 px-4 py-3 hover:bg-hover">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1.5">
              <StatusValue name={state(row) || (schedule ? "" : "Submitted")} />
              {schedule && <span className="font-medium">{String(raw(row, "schedule") ?? "")}</span>}
              {typeof row.app === "string" && row.app !== selected?.app && <AppLink app={row.app} />}
              {typeof at === "number" && !(schedule && (row.paused || row.deleted)) && (
                <time className="ml-auto text-xs tabular-nums text-fg-muted" title={new Date(at).toLocaleString()}>
                  {schedule && "Next run "}
                  {display("at", at)}
                </time>
              )}
            </div>
            {id && (
              <a
                className="focus-ring text-icon-muted after:absolute after:inset-0 hover:text-fg"
                href={href(page, id)}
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

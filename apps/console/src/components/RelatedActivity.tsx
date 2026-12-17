/**
 * Scoped histories reused by application and resource screens.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { CalendarIcon, MonitorIcon, PlayIcon, UploadIcon, ZapIcon } from "@envoyos/ui/icons"
import { MachineIcon, useMachineRows } from "../features/platform/components/MachineIdentity.tsx"
import { AppLink } from "./RecordLinks.tsx"

import type { Page } from "../features/shell/model/pages.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { display, type Entry, keyOf, state, title, type View } from "../lib/records.ts"
import { Status } from "./Status.tsx"

const sections = {
  audit: ["Recent share activity", CalendarIcon, "at"],
  "agent-runs": ["Recent agent runs", PlayIcon, "updated"],
  machines: ["Machines", MonitorIcon, "heartbeat"],
  executions: ["Recent requests", ZapIcon, "started"],
  uploads: ["Uploads", UploadIcon, "created"],
  runs: ["Recent runs", PlayIcon, "updated"],
  schedules: ["Schedules", CalendarIcon, "nextAt"],
  events: ["Recent events", ZapIcon, "occurred"]
} as const

interface Props {
  label?: string
  match: (row: Entry) => boolean
  view: View
  href: (page: Page, id?: string) => string
  operator: ReturnType<typeof bind>
}

/**
 * Keep loading and retry local to each activity panel.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RelatedActivity(
  { match, view, operator, page, href, label: heading }: Props & { page: keyof typeof sections }
) {
  const [defaultLabel, Icon, time] = sections[page]
  const label = heading ?? defaultLabel
  const { result, refresh } = useQuery(operator.list({ ...view, page, id: "", before: "" }))
  const records = result._tag === "Success" ? result.value.filter(match) : []
  const machines = useMachineRows(page === "machines" ? records : [], operator.preview)
  const rows = page === "machines" ? machines : records
  const recent = rows.slice(0, 6)
  const history = rows.slice(0, 24).reverse()

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-hairline">
      <h3 className="flex h-11 items-center gap-2 border-b border-hairline bg-panel/50 px-4 font-medium">
        <Icon size={15} className="text-fg-muted" />
        {label}
      </h3>
      {result._tag === "Failure" ?
        (
          <button className="p-4 text-fg-muted hover:text-fg" onClick={refresh}>
            Couldn’t load {label.toLowerCase()}. Try again
          </button>
        ) :
        result._tag === "Initial" ?
        <p role="status" className="p-4 text-fg-muted">Loading…</p> :
        !rows.length ?
        <p className="p-4 text-fg-muted">No {label.toLowerCase()}</p> :
        (
          <>
            {page === "runs" && (
              <div className="flex items-center gap-1 px-4 py-3">
                {history.map((row) => (
                  <a
                    key={keyOf(row)}
                    href={href(page, keyOf(row))}
                    title={title(row) + " " + state(row)}
                    aria-label={title(row) + " " + state(row)}
                    className={"h-6 max-w-2 flex-1 rounded-sm hover:opacity-75 " + (state(row) === "failed"
                      ? "bg-danger"
                      : state(row) === "completed"
                      ? "bg-teal-500"
                      : "bg-icon-muted")}
                  />
                ))}
                <span className="ml-auto shrink-0 pl-2 text-xs text-fg-muted">
                  {history.filter((row) => state(row) === "completed").length} of {history.length} completed
                </span>
              </div>
            )}
            {recent.map((row) => (
              <div
                key={keyOf(row)}
                className="relative flex items-center justify-between gap-3 px-4 py-3 hover:bg-hover"
              >
                <div className="min-w-0">
                  <p className="truncate">
                    <a className="after:absolute after:inset-0" href={href(page, keyOf(row))}>
                      {page === "machines" && <MachineIcon row={row} />}{" "}
                      {view.page === "workflows" ? keyOf(row) : title(row)}
                    </a>
                    {view.page === "workflows" && typeof row.app === "string" && (
                      <span className="ml-2">
                        <AppLink app={row.app} />
                      </span>
                    )}
                  </p>
                  {row[time] != null && (
                    <p className="text-xs text-fg-muted">
                      {page === "schedules" ? "Next run " : ""}
                      {display(time, row[time])}
                    </p>
                  )}
                </div>
                <Status row={row} />
              </div>
            ))}
          </>
        )}
    </section>
  )
}

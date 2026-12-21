/**
 * Scoped histories reused by application and resource screens.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { CalendarIcon, MonitorIcon, PlayIcon, UploadIcon, ZapIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { type AsyncResult, Atom } from "effect/reactivity"
import type { ReactNode } from "react"
import { eventsAtom } from "../features/execution/atoms/events.ts"
import { runsAtom } from "../features/execution/atoms/runs.ts"
import { schedulesAtom } from "../features/execution/atoms/schedules.ts"
import { MachineIcon } from "../features/platform/components/MachineIdentity.tsx"

import type { Page } from "../features/shell/model/pages.ts"
import type { bind } from "../lib/atomRegistry.ts"
import { display, type Entry, keyOf, recordName, state, type View } from "../lib/records.ts"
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

// Execution pages own typed reads, so their panels read the newest page from them.
const owned: Partial<Record<keyof typeof sections, Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<Entry>, unknown>>>> =
  {
    runs: Atom.mapResult(runsAtom(""), ({ items }) => items),
    events: Atom.mapResult(eventsAtom(""), ({ items }) => items),
    schedules: schedulesAtom
  }

interface Props {
  label?: string
  renderRows?: (rows: ReadonlyArray<Entry>) => ReactNode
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
  { match, view, operator, page, href, renderRows, label }: Props & { page: keyof typeof sections }
) {
  const source = owned[page] ?? operator.list({ ...view, page, id: "", before: "" }).atom
  const result = useAtomValue(source)
  const refresh = useAtomRefresh(source)
  const rows = result._tag === "Success" ? result.value.filter(match) : []

  return (
    <ActivityPanel
      page={page}
      href={href}
      label={label}
      renderRows={renderRows}
      loading={result._tag === "Initial"}
      failed={result._tag === "Failure"}
      rows={rows}
      retry={refresh}
      id={"related-" + view.page + "-" + page}
    />
  )
}

/**
 * The same panel for a feature that reads its own atom. Pass the filtered rows and the atom's state.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivityPanel({ page, href, renderRows, label: heading, loading, failed, rows, retry, id }: {
  page: keyof typeof sections
  href: (page: Page, id?: string) => string
  label?: string | undefined
  renderRows?: ((rows: ReadonlyArray<Entry>) => ReactNode) | undefined
  loading: boolean
  failed: boolean
  rows: ReadonlyArray<Entry>
  retry: () => void
  id: string
}) {
  const [defaultLabel, Icon, time] = sections[page]
  const label = heading ?? defaultLabel
  const visible: ReadonlyArray<Entry> = loading
    ? (page === "runs" ? ["Recent execution", "Scheduled execution", "Previous execution"] : ["Recent activity"])
      .map((name) => ({ name, status: "Completed", [time]: Date.now() }))
    : rows
  const recent = visible.slice(0, 6)
  const history = visible.slice(0, 24).reverse()

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-hairline">
      <h3 className="flex h-11 items-center gap-2 border-b border-hairline bg-panel/50 px-4 font-medium">
        <Icon size={15} className="text-fg-muted" />
        {label}
      </h3>
      {failed ?
        (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-fg-muted">
            Couldn’t load {label.toLowerCase()}.
            <Button size="sm" variant="secondary" onClick={retry}>Try again</Button>
          </div>
        ) :
        !visible.length ?
        <p className="p-4 text-fg-muted">No {label.toLowerCase()}</p> :
        (
          <Skeleton loading={loading} label={"Loading " + label.toLowerCase()} id={id}>
            {!renderRows && page === "runs" && (
              <div className="flex items-center gap-1 px-4 py-3">
                {history.map((row) => (
                  <a
                    key={keyOf(row)}
                    href={href(page, keyOf(row))}
                    title={recordName(page, row) + " " + state(row)}
                    aria-label={recordName(page, row) + " " + state(row)}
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
            {renderRows ? renderRows(visible) : recent.map((row) => (
              <div
                key={keyOf(row)}
                className="relative flex items-center justify-between gap-3 px-4 py-3 hover:bg-hover"
              >
                <div className="min-w-0">
                  <p className="truncate">
                    <a className="after:absolute after:inset-0" href={href(page, keyOf(row))}>
                      {page === "machines" && <MachineIcon row={row} />} {recordName(page, row)}
                    </a>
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
          </Skeleton>
        )}
    </section>
  )
}

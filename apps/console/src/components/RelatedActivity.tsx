/**
 * Scoped histories reused by application and resource screens.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomRefresh, useAtomValue } from "@envoyos/react/Runtime"
import { Button } from "@envoyos/ui/button"
import { useFormat } from "@envoyos/ui/format-provider"
import { CalendarIcon, MonitorIcon, PlayIcon, type SystemIcon, UploadIcon, ZapIcon } from "@envoyos/ui/icons"
import { Skeleton } from "@envoyos/ui/skeleton"
import { statusColor } from "@envoyos/ui/status"
import { type AsyncResult, Atom } from "effect/reactivity"
import type { ComponentType, ReactNode } from "react"

import { auditName } from "../features/access/model/auditName.ts"
import { eventsAtom } from "../features/execution/atoms/events.ts"
import { runsAtom } from "../features/execution/atoms/runs.ts"
import { schedulesAtom } from "../features/execution/atoms/schedules.ts"
import { executionName } from "../features/execution/model/recordName.ts"
import { MachineIcon } from "../features/platform/components/MachineIdentity.tsx"
import type { Page } from "../features/shell/model/pages.ts"
import { type DisplayRecord, keyOf, state, title } from "../lib/displayRecord.ts"
import { display } from "../lib/displayValue.ts"
import type { View } from "../lib/routeView.ts"
import { Status, statusKind } from "./Status.tsx"

// The most recent rows a panel lists. Its loading placeholder renders the same number.
const recentRows = 6

interface Section {
  readonly label: string
  readonly Icon: SystemIcon
  /** The field the row's time is in. */
  readonly time: string
  readonly name?: (row: DisplayRecord) => string
  readonly Mark?: ComponentType<{ row: DisplayRecord }>
  /** Show the recent outcomes as a strip above the rows. */
  readonly strip?: boolean
  /** Words before the time, as in "Next run". */
  readonly prefix?: string
}

const sections = {
  audit: { label: "Recent share activity", Icon: CalendarIcon, time: "at", name: auditName },
  "agent-runs": { label: "Recent agent runs", Icon: PlayIcon, time: "updated" },
  machines: { label: "Machines", Icon: MonitorIcon, time: "heartbeat", Mark: MachineIcon },
  executions: { label: "Recent requests", Icon: ZapIcon, time: "started" },
  uploads: { label: "Uploads", Icon: UploadIcon, time: "created" },
  runs: { label: "Recent runs", Icon: PlayIcon, time: "updated", name: executionName, strip: true },
  schedules: { label: "Schedules", Icon: CalendarIcon, time: "nextAt", name: executionName, prefix: "Next run " },
  events: { label: "Recent events", Icon: ZapIcon, time: "occurred", name: executionName }
} satisfies Partial<Record<Page, Section>>

// Each panel reads the newest page of its resource.
const sources = {
  runs: Atom.mapResult(runsAtom(""), ({ items }): ReadonlyArray<DisplayRecord> => items),
  events: Atom.mapResult(eventsAtom(""), ({ items }): ReadonlyArray<DisplayRecord> => items),
  schedules: schedulesAtom
} satisfies Record<string, Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<DisplayRecord>, unknown>>>

interface Props {
  label?: string
  renderRows?: (rows: ReadonlyArray<DisplayRecord>) => ReactNode
  match: (row: DisplayRecord) => boolean
  view: View
  href: (page: Page, id?: string) => string
}

/**
 * Keep loading and retry local to each activity panel.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RelatedActivity(
  { match, view, page, href, renderRows, label }: Props & { page: keyof typeof sources }
) {
  const source = sources[page]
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
  renderRows?: ((rows: ReadonlyArray<DisplayRecord>) => ReactNode) | undefined
  loading: boolean
  failed: boolean
  rows: ReadonlyArray<DisplayRecord>
  retry: () => void
  id: string
}) {
  const format = useFormat()
  const section: Section = sections[page]
  const { Icon, time, Mark, strip = false, prefix = "" } = section
  const nameOf = section.name ?? title
  const label = heading ?? section.label
  // The placeholder fills every row the panel shows, so the panels below it do not move when the rows arrive.
  const visible: ReadonlyArray<DisplayRecord> = loading
    ? Array.from({ length: recentRows }, (_, index) => ({
      id: "loading-" + index,
      name: "Recent activity",
      status: "Completed",
      [time]: Date.now()
    }))
    : rows
  const recent = visible.slice(0, recentRows)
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
            {!renderRows && strip && (
              <div className="flex items-center gap-1 px-4 py-3">
                {history.map((row) => (
                  <a
                    key={keyOf(row)}
                    href={href(page, keyOf(row))}
                    title={nameOf(row) + " " + state(row)}
                    aria-label={nameOf(row) + " " + state(row)}
                    className="h-6 max-w-2 flex-1 rounded-sm hover:opacity-75"
                    style={{ backgroundColor: statusColor(statusKind(state(row))) }}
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
                      {Mark && <Mark row={row} />} {nameOf(row)}
                    </a>
                  </p>
                  {row[time] != null && (
                    <p className="text-xs text-fg-muted">
                      {prefix}
                      {display(time, row[time], format)}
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

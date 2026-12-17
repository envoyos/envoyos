import { AppLabel } from "@envoyos/react-host/AppLabel"
import { ClockIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Progress } from "@envoyos/ui/progress"
import { Schema } from "effect"
import { Fragment, lazy, Suspense } from "react"
import { Notification } from "../features/activity/components/Notification.tsx"
import { RowActions } from "../features/intelligence/components/RowActions.tsx"
import { ApplicationIdentity } from "../features/platform/components/ApplicationIdentity.tsx"
import { MachineIcon } from "../features/platform/components/MachineIdentity.tsx"
import { useScreen } from "../hooks/useScreen.ts"
import { caption, type Column, raw } from "../lib/collection.ts"
import { type Entry, keyOf, title } from "../lib/records.ts"
import { collectionOnly } from "../lib/view.ts"
import type { Screen } from "../providers/ScreenContext.tsx"
import type { Settings } from "./DisplayOptions.tsx"
import { AppLink, RecordId } from "./RecordLinks.tsx"
import { FilterValue } from "./ViewMenu.tsx"

const MetricTrend = lazy(() => import("./MetricTrend.tsx").then(({ MetricTrend }) => ({ default: MetricTrend })))

const day = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })
const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })

function groupRecords(rows: ReadonlyArray<Entry>, keyOfRow: (row: Entry) => string, empty: ReadonlyArray<string> = []) {
  const groups = new Map<string, Array<Entry>>()
  for (const option of empty) groups.set(option, [])
  for (const row of rows) {
    const key = keyOfRow(row)
    const items = groups.get(key)
    if (items) items.push(row)
    else groups.set(key, [row])
  }
  return groups
}

function Property({ row, column }: { row: Entry; column: Column }) {
  const { href } = useScreen()
  const value = caption(row, column.field)
  if (column.field === "measurement") {
    return (
      <span className="flex items-center gap-4 tabular-nums">
        {value}
        <span className="w-28 [&_svg]:mt-0">
          <Suspense fallback={null}>
            <MetricTrend row={row} />
          </Suspense>
        </span>
      </span>
    )
  }
  if (column.field === "linkedProfiles" && value !== "—") {
    return (
      <a className="relative inline-flex max-w-72 flex-wrap gap-1 hover:text-fg" href={href("models")}>
        {value.split(", ").map((name) => <span className="rounded-md bg-field px-1.5 py-0.5" key={name}>{name}</span>)}
      </a>
    )
  }
  if (column.field === "used" && typeof row.utilization === "number") {
    return (
      <span className="flex items-center gap-2 tabular-nums">
        <Progress size="sm" className="w-20" value={row.utilization} aria-label="Budget used" />
        {value}
      </span>
    )
  }
  if (column.field === "roles" && Array.isArray(row.roles) && row.roles.length) {
    return (
      <span className="grid gap-1">
        {row.roles.filter(Schema.is(Schema.Struct({ app: Schema.String, role: Schema.String }))).map((
          { app, role }
        ) => (
          <span key={app + "/" + role} className="flex items-center gap-1.5">
            <AppLink app={app} />
            <span className="text-fg-subtle">/</span>
            {role}
          </span>
        ))}
      </span>
    )
  }
  if (column.field === "modes" && Array.isArray(row.modes)) {
    return (
      <span className="flex flex-wrap gap-1">
        {row.modes.map((mode) => (
          <span key={String(mode)} className="rounded-md bg-field px-1.5 py-0.5 text-[11px] capitalize">
            {String(mode)}
          </span>
        ))}
      </span>
    )
  }
  if (column.field === "apps" && Array.isArray(row.apps) && row.apps.length) {
    return <span className="flex gap-2">{row.apps.map((app) => <AppLink key={app} app={String(app)} />)}</span>
  }

  if (column.field === "id") return <RecordId row={row} />
  if (column.field === "app" && typeof row.app === "string") return <AppLink app={row.app} />
  if (column.field === "trace" && typeof row.trace === "string" && row.trace) {
    return <Identifier value={row.trace} href={href("traces", row.trace.split(":")[0])} />
  }
  if (["guestId", "resourceId", "correlation", "causation"].includes(column.field) && value !== "—") {
    return <Identifier value={value} />
  }
  if (column.field === "progress" && typeof row.progress === "number") {
    return (
      <span className="inline-flex items-center gap-2">
        <Progress className="w-16" aria-label="Progress" size="sm" value={row.progress} />
        {value}
      </span>
    )
  }
  if (column.field === "version" && value !== "—") {
    return <span className="font-mono text-[11px]">v{value.replace(/^v/, "")}</span>
  }
  if (value === "—") return <span>—</span>
  return (
    <span className="inline-flex min-w-0 max-w-48 items-center gap-1.5 truncate" title={value}>
      <FilterValue label={column.label} value={value} />
    </span>
  )
}

/** @stability unstable */
export function RecordLayouts(
  { rows, columns, settings, view, href }: Pick<Screen, "rows" | "view" | "href"> & {
    columns: Array<Column>
    settings: Settings
  }
) {
  const { layout, group, hidden } = settings
  const board = layout === "Board"
  const timeline = layout === "Timeline"
  const dimension = columns.find((c) => c.field === group)
  const lane = board
    ? columns.find((c) => c.groupable && c.field === settings.rowGroup && c.field !== group)
    : undefined
  const properties = columns.filter((c) =>
    !hidden.includes(c.field) && c.field !== group &&
    c.field !== lane?.field &&
    !rows.every((row) => raw(row, c.field) === title(row))
  )
  const target = view.page === "overview" || view.page === "queues" ? "runs" : view.page
  const link = (row: Entry) =>
    target === "traces"
      ? typeof row.trace === "string" ? href("traces", row.trace) : undefined
      : href(target, keyOf(row))
  function label(row: Entry) {
    if (view.page === "inbox") return <Notification item={row} />
    if (view.page === "machines") {
      return (
        <span className="inline-flex gap-2 items-center">
          <MachineIcon row={row} />
          {title(row)}
        </span>
      )
    }

    if (view.page === "activity") {
      return <span data-record="" className="block max-w-80 truncate" title={String(row.name)}>{title(row)}</span>
    }
    if (view.page === "applications") return <ApplicationIdentity app={row} detail={href("applications", keyOf(row))} />
    if (view.page === "usage" && row.app === title(row)) return <AppLink app={title(row)} />
    if (collectionOnly.has(view.page)) return <span className="text-[13px] font-medium">{title(row)}</span>
    return row.app === title(row) ? <AppLabel app={title(row)} /> : title(row)
  }
  const stack = [
    "accounts",
    "bindings",
    "integrations",
    "executions",
    "webhooks",
    "guests",
    "shares",
    "sessions",
    "devices",
    "credentials",
    "audit",
    "storage",
    "uploads",
    "backups",
    "incidents",
    "alerts"
  ].includes(view.page)
  const inline = view.page === "applications" || collectionOnly.has(view.page)
  const menu = ["agents", "mcp", "budgets", "models", "providers", "guests", "shares", "notifications"].includes(
    view.page
  )
  const groups = groupRecords(rows, (row) => {
    const value = raw(row, group)
    return timeline && typeof value === "number" ? day.format(value) : String(value)
  }, board && settings.emptyColumns !== false ? dimension?.options : [])
  return (
    <div className={board ? "flex items-stretch gap-2 overflow-x-auto px-2 pb-6" : "px-3 pb-4 @min-[720px]:px-[22px]"}>
      {(board && settings.reverseColumns ? [...groups].reverse() : [...groups]).map(([key, items]) => (
        <section
          key={key}
          className={board
            ? "w-[354px] max-w-[90%] shrink-0 rounded-lg bg-black/[.025] dark:bg-black/15 px-[13px] pb-3"
            : "mb-4 min-w-0"}
        >
          {dimension && (
            <h3 className="flex h-12 items-center gap-2 px-1.5 text-[13px] font-medium tracking-normal">
              {timeline ? <ClockIcon size={14} className="text-icon" /> : null}
              {key
                ? dimension.field === "app"
                  ? <AppLink app={key} />
                  : <FilterValue label={dimension.label} value={key} />
                : timeline
                ? "No date"
                : "No " + dimension.label.toLowerCase()}
              <span className="text-fg-muted tabular-nums">{items.length}</span>
            </h3>
          )}
          {layout === "Table" ?
            (
              <div className="overflow-auto rounded-lg border border-hairline">
                <table
                  data-stack={stack || undefined}
                  className="w-full whitespace-nowrap text-left text-xs [&_th]:bg-panel [&_th]:font-medium [&_th]:text-fg-muted [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2.5"
                >
                  <thead>
                    <tr>
                      <th>
                        {view.page === "activity" || view.page === "events"
                          ? "Event"
                          : view.page === "inbox"
                          ? "Notification"
                          : "Name"}
                      </th>
                      {properties.map((c) => <th key={c.field}>{c.label}</th>)}
                      {menu && (
                        <th className="sticky right-0 w-10">
                          <span className="sr-only">Actions</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((row, i) => (
                      <tr
                        key={keyOf(row) + i}
                        className="relative border-t border-hairline hover:bg-hover focus-within:bg-hover"
                      >
                        <td>
                          {inline ? label(row) : (
                            <a
                              data-record=""
                              className="block max-w-80 truncate text-[13px] font-medium after:absolute after:inset-0"
                              href={link(row)}
                            >
                              {label(row)}
                            </a>
                          )}
                        </td>
                        {properties.map((c) => (
                          <td data-label={c.label} className="text-fg-muted" key={c.field}>
                            <Property row={row} column={c} />
                          </td>
                        ))}
                        {menu && (
                          <td className="sticky right-0 bg-bg whitespace-normal text-[13px] shadow-[-1px_0_var(--color-hairline)]">
                            <RowActions row={row} />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) :
            (
              <div
                className={board
                  ? "grid gap-2"
                  : timeline
                  ? "ml-2 border-l border-hairline pl-4"
                  : "divide-y divide-hairline border-y border-hairline"}
              >
                {(lane ? [...groupRecords(items, (row) => String(raw(row, lane.field)))] : [["", items] as const]).map((
                  [groupName, members]
                ) => (
                  <Fragment key={groupName}>
                    {lane && (
                      <h4 className="flex gap-2 items-center px-1 pt-2 text-xs text-fg-muted">
                        {lane.field === "app" && groupName ? <AppLink app={groupName} /> : (
                          <FilterValue
                            label={lane.label}
                            value={groupName || "No " + lane.label.toLowerCase()}
                          />
                        )}
                        {members.length}
                      </h4>
                    )}
                    {members.map((row, i) => (
                      <div
                        key={keyOf(row) + i}
                        data-surface={board ? "card" : undefined}
                        className={board
                          ? "relative block min-w-0 min-h-[66px] rounded-md bg-panel px-3 py-2.5 tracking-normal text-fg hover:bg-selected"
                          : "relative flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-3 hover:bg-hover"}
                      >
                        {timeline && (
                          <span className="w-20 shrink-0 text-xs tabular-nums text-fg-muted before:absolute before:-left-[20px] before:mt-1 before:size-2 before:rounded-full before:border-2 before:border-icon-muted before:bg-bg">
                            {typeof row[group] === "number" ? time.format(row[group]) : "—"}
                          </span>
                        )}
                        <div
                          className="block min-w-0 flex-1 basis-40 truncate font-medium"
                          title={inline ? undefined : title(row)}
                        >
                          {inline
                            ? label(row)
                            : (
                              <a data-record="" href={link(row)} className="after:absolute after:inset-0">
                                {label(row)}
                              </a>
                            )}
                        </div>
                        {board && view.page !== "inbox" && typeof row.summary === "string" && (
                          <p className="mt-1 line-clamp-2 text-xs text-fg-muted">{row.summary}</p>
                        )}
                        <span
                          className={"flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted " +
                            (board ? "mt-3" : "")}
                        >
                          {properties.filter((c) => raw(row, c.field) !== "").map((c) => (
                            <Property key={c.field} column={c} row={row} />
                          ))}
                          {menu && (
                            <span className="ml-auto text-[13px] text-fg">
                              <RowActions row={row} />
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </Fragment>
                ))}
                {!items.length && (
                  <p className="rounded-lg border border-dashed border-hairline py-5 text-center text-xs text-fg-muted">
                    No items
                  </p>
                )}
              </div>
            )}
        </section>
      ))}
    </div>
  )
}

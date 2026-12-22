import { AppLabel } from "@envoyos/react-host/AppLabel"
import { ChevronRightIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Progress } from "@envoyos/ui/progress"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Option, Schema } from "effect"
import { Fragment, lazy, Suspense } from "react"
import { Notification } from "../features/activity/components/Notification.tsx"
import { RowActions } from "../features/intelligence/components/RowActions.tsx"
import { ApplicationIdentity } from "../features/platform/components/ApplicationIdentity.tsx"
import { MachineIcon } from "../features/platform/components/MachineIdentity.tsx"
import { ApplicationRow } from "../features/platform/model/application.ts"
import { pageDefinitions } from "../features/shell/model/pages.ts"
import { useScreen } from "../hooks/useScreen.ts"
import { caption, type Column, raw } from "../lib/collection.ts"
import { type DisplayRecord, keyedRows, keyOf, recordName, state, title } from "../lib/displayRecord.ts"
import { humanize } from "../lib/humanize.ts"
import type { Screen } from "../providers/ScreenContext.tsx"
import type { Settings } from "./DisplayOptions.tsx"
import { AppLink, RecordId } from "./RecordLinks.tsx"
import { RecordTimeline } from "./RecordTimeline.tsx"
import { statusKind } from "./Status.tsx"
import { FilterValue } from "./ViewMenu.tsx"

const decodeApplication = Schema.decodeUnknownOption(ApplicationRow)

const MetricTrend = lazy(() => import("./MetricTrend.tsx").then(({ MetricTrend }) => ({ default: MetricTrend })))

function groupRecords(
  rows: ReadonlyArray<DisplayRecord>,
  keyOfRow: (row: DisplayRecord) => string,
  empty: ReadonlyArray<string> = []
) {
  const groups = new Map<string, Array<DisplayRecord>>()
  for (const option of empty) groups.set(option, [])
  for (const row of rows) {
    const key = keyOfRow(row)
    const items = groups.get(key)
    if (items) items.push(row)
    else groups.set(key, [row])
  }
  return groups
}

function Property({ row, column }: { row: DisplayRecord; column: Column }) {
  const { href } = useScreen()
  const value = caption(row, column.field)
  if (column.field === "measurement") {
    return (
      <span className="flex items-center gap-4 tabular-nums">
        {value}
        <span className="w-28 [&_svg]:mt-0">
          <Suspense
            fallback={
              <span role="status" aria-label="Loading trend" className="mt-3 flex h-10 items-center">
                <SkeletonBox width="100%" height={40} />
              </span>
            }
          >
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
            <span title={role}>{humanize(role)}</span>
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
    return (
      <span className="flex flex-wrap gap-2">{row.apps.map((app) => <AppLink key={app} app={String(app)} />)}</span>
    )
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
    const kind = statusKind(state(row))
    const tone = kind === "failed" ? "danger" : kind === "canceled" ? "neutral" : undefined

    return (
      <span className="inline-flex items-center gap-2">
        <Progress className="w-16" aria-label="Progress" size="sm" value={row.progress} tone={tone} />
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
  { rows, columns, settings, view, href }: Pick<Screen, "view" | "href"> & {
    rows: ReadonlyArray<DisplayRecord>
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
  const target = view.page === "queues" ? "runs" : view.page
  const link = (row: DisplayRecord) =>
    target === "traces"
      ? typeof row.trace === "string" ? href("traces", row.trace) : undefined
      : href(target, keyOf(row))
  function label(row: DisplayRecord) {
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
      return (
        <a
          data-record=""
          href={href("events", keyOf(row), view.before)}
          className={timeline ? "hover:underline" : "block max-w-80 truncate hover:underline"}
          title={String(row.name)}
        >
          {title(row)}
          {timeline && <ChevronRightIcon size={14} className="shrink-0 text-icon" />}
        </a>
      )
    }
    if (view.page === "applications") {
      const app = decodeApplication(row)
      if (Option.isSome(app)) return <ApplicationIdentity app={app.value} detail={href("applications", app.value.id)} />
    }
    if (view.page === "usage" && row.app === title(row)) return <AppLink app={title(row)} />
    if (row.app === title(row)) return <AppLabel app={title(row)} />
    const name = recordName(view.page, row)
    return <span className="text-[13px] font-medium" title={name !== title(row) ? title(row) : undefined}>{name}</span>
  }
  const inline = view.page === "applications" || pageDefinitions[view.page].records === false
  const menu = ["agents", "mcp", "budgets", "models", "providers", "guests", "shares", "notifications"].includes(
    view.page
  )
  if (timeline && dimension) {
    return (
      <RecordTimeline
        key={group}
        rows={rows}
        field={dimension}
        showApp={!hidden.includes("app")}
        heading={(row) => (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              {inline
                ? label(row)
                : (
                  <a data-record="" className="hover:underline" href={link(row)}>
                    {label(row)}
                    {link(row) && <ChevronRightIcon size={14} className="shrink-0 text-icon" />}
                  </a>
                )}
            </div>
            {menu && <RowActions row={row} />}
          </div>
        )}
        details={(row) =>
          properties.filter((column) => raw(row, column.field) !== "").map((column) => (
            <div key={column.field} className="grid grid-cols-[35%_minmax(0,1fr)] gap-2">
              <dt className="text-fg-muted">{column.label}</dt>
              <dd className="min-w-0 wrap-anywhere [&>*]:max-w-full">
                <Property row={row} column={column} />
              </dd>
            </div>
          ))}
      />
    )
  }

  const groups = groupRecords(
    rows,
    (row) => String(raw(row, group)),
    board && settings.emptyColumns !== false ? dimension?.options : []
  )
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
              {key
                ? dimension.field === "app"
                  ? <AppLink app={key} />
                  : <FilterValue label={dimension.label} value={key} />
                : "No " + dimension.label.toLowerCase()}
              <span className="text-fg-muted tabular-nums">{items.length}</span>
            </h3>
          )}
          {layout === "Table" ?
            (
              <div className="overflow-auto rounded-lg border border-hairline">
                <table
                  data-stack=""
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
                    {keyedRows(items).map(({ row, key }) => (
                      <tr
                        key={key}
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
                    {keyedRows(members).map(({ row, key }) => (
                      <div
                        key={key}
                        data-surface={board ? "card" : undefined}
                        className={board
                          ? "relative block min-w-0 min-h-[66px] rounded-md bg-panel px-3 py-2.5 tracking-normal text-fg hover:bg-selected"
                          : "relative flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-3 hover:bg-hover"}
                      >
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

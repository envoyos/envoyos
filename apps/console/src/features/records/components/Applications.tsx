/**
 * Application inventory and recent owner activity.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import {
  CalendarIcon,
  CameraIcon,
  ChartLineIcon,
  ChartSplineIcon,
  ChevronRight,
  FolderIcon,
  PlayIcon,
  ZapIcon
} from "@envoyos/ui/icons"

import type { bind } from "../../../lib/atomRegistry.ts"
import type { Page } from "../../shell/model/pages.ts"
import { display, type Entry, keyOf, state, title, type View } from "../model/records.ts"
import { Status } from "./Status.tsx"

type Link = (page: Page, id?: string) => string

const marks = new Map([
  ["tide", [ChartSplineIcon, "bg-sky-500/15 text-sky-600 dark:text-sky-300"] as const],
  ["drive", [FolderIcon, "bg-amber-500/15 text-amber-700 dark:text-amber-300"] as const],
  ["photos", [CameraIcon, "bg-rose-500/15 text-rose-600 dark:text-rose-300"] as const],
  ["analytics", [ChartLineIcon, "bg-teal-500/15 text-teal-700 dark:text-teal-300"] as const]
])

function Identity({ app }: { app: Entry }) {
  const [Icon, color] = marks.get(keyOf(app)) ?? [null, "bg-accent-solid/15 text-fg"]
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className={"grid size-10 shrink-0 place-items-center rounded-[11px] text-base font-semibold " + color}
      >
        {Icon ? <Icon size={22} /> : title(app).slice(0, 2).toUpperCase()}
      </span>
      <div className="min-w-0">
        <h2 className="truncate font-semibold text-sm">{title(app)}</h2>
        <p className="truncate text-xs text-fg-muted">{String(app.host ?? keyOf(app))}</p>
      </div>
    </div>
  )
}

function Capabilities({ app }: { app: Entry }) {
  if (!Array.isArray(app.capabilities) || !app.capabilities.length) return null

  return (
    <div className="flex flex-wrap gap-1.5">
      {app.capabilities.map((item) => (
        <span key={item} className="rounded-md bg-field px-2 py-0.5 text-xs text-fg-muted capitalize wrap-anywhere">
          {item}
        </span>
      ))}
    </div>
  )
}

/**
 * Link directly to each registered application.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationGrid({ rows, href }: { rows: ReadonlyArray<Entry>; href: Link }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-3 p-3 @min-[640px]:px-6">
      {rows.map((app) => (
        <a
          key={keyOf(app)}
          data-record=""
          href={href("applications", keyOf(app))}
          className="grid gap-5 rounded-xl border border-hairline bg-panel/40 p-4 transition-colors hover:bg-hover"
        >
          <div className="flex items-center justify-between gap-2">
            <Identity app={app} />
            <ChevronRight size={16} className="shrink-0 text-fg-muted" />
          </div>
          <Capabilities app={app} />
          <div className="flex justify-between gap-2 text-xs text-fg-muted">
            <Status row={app} />
            <span>{String(app.version ?? keyOf(app))}</span>
          </div>
        </a>
      ))}
    </div>
  )
}

const sections = {
  runs: ["Recent runs", PlayIcon, "updated"],
  schedules: ["Schedules", CalendarIcon, "nextAt"],
  events: ["Recent events", ZapIcon, "occurred"]
} as const

interface Props {
  app: Entry
  view: View
  href: Link
  operator: ReturnType<typeof bind>
}

function Activity({ app, view, operator, page, href }: Props & { page: keyof typeof sections }) {
  const [label, Icon, time] = sections[page]
  const { result, refresh } = useQuery(operator.list({ ...view, page, id: "", before: "" }))
  const rows = result._tag === "Success" ? result.value.filter((row) => row.app === keyOf(app)) : []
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
              <a
                key={keyOf(row)}
                href={href(page, keyOf(row))}
                className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-hover"
              >
                <div className="min-w-0">
                  <p className="truncate">{title(row)}</p>
                  {row[time] != null && (
                    <p className="text-xs text-fg-muted">
                      {page === "schedules" ? "Next run " : ""}
                      {display(time, row[time])}
                    </p>
                  )}
                </div>
                <Status row={row} />
              </a>
            ))}
          </>
        )}
    </section>
  )
}

/**
 * Related collections share the operator’s grant and refresh keys.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationScreen(props: Props) {
  const { app } = props
  return (
    <article className="mx-auto grid max-w-5xl gap-5 px-4 pt-7 pb-20 @min-[640px]:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Identity app={app} />
        <Status row={app} />
      </header>
      <Capabilities app={app} />
      <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
        <Activity {...props} page="runs" />
        <div className="grid min-w-0 gap-4">
          <Activity {...props} page="schedules" />
          <Activity {...props} page="events" />
        </div>
      </div>
      <dl className="grid gap-3 border-t border-hairline pt-4">
        {["id", "version", "proxy", "jobs", "integrations", "commands", "widgets", "actions"].map((key) => {
          const value = app[key]
          if (value == null || (Array.isArray(value) && !value.length)) return null
          return (
            <div key={key} className="grid grid-cols-[7rem_1fr] gap-3">
              <dt className="text-fg-muted capitalize">{key === "id" ? "Application ID" : key}</dt>
              <dd className="wrap-anywhere">
                {Array.isArray(value)
                  ? value.map((item) => typeof item === "string" ? item : title(item)).join(", ")
                  : display(key, value)}
              </dd>
            </div>
          )
        })}
      </dl>
    </article>
  )
}

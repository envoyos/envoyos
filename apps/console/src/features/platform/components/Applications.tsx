/**
 * Application inventory and recent owner activity.
 * @stability unstable
 * @since 0.0.1
 */
import { CameraIcon, ChartLineIcon, ChevronRight, FolderIcon } from "@envoyos/ui/icons"

import { ProviderMark } from "../../../components/ProviderMark.tsx"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { Status } from "../../../components/Status.tsx"
import type { bind } from "../../../lib/atomRegistry.ts"
import { display, type Entry, keyOf, title, type View } from "../../../lib/records.ts"
import type { Page } from "../../shell/model/pages.ts"

type Link = (page: Page, id?: string) => string

const marks = new Map([
  ["tide", [null, "bg-sky-500/15 text-sky-600 dark:text-sky-300"] as const],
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
        {keyOf(app) === "tide"
          ? <ProviderMark provider="tide" />
          : Icon
          ? <Icon size={22} />
          : title(app).slice(0, 2).toUpperCase()}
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

interface Props {
  app: Entry
  view: View
  href: Link
  operator: ReturnType<typeof bind>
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
      <nav className="flex gap-4 text-xs font-medium text-fg-muted [&_a:hover]:text-fg">
        {(["logs", "traces"] as const).map((page) => (
          <a key={page} className="capitalize" href={props.href(page) + "&app=" + encodeURIComponent(keyOf(app))}>
            {page}
          </a>
        ))}
      </nav>
      <div className="grid items-start gap-4 @min-[720px]:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="runs" />
          <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="machines" />
        </div>
        <div className="grid min-w-0 gap-4">
          <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="schedules" />
          <RelatedActivity {...props} match={(row) => row.app === keyOf(app)} page="events" />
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

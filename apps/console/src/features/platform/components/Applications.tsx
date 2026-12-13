/**
 * Application inventory and recent owner activity.
 * @stability unstable
 * @since 0.0.1
 */
import { ChevronRight } from "@envoyos/ui/icons"

import { AppMark } from "@envoyos/ui/app-label"
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { Status } from "../../../components/Status.tsx"
import type { bind } from "../../../lib/atomRegistry.ts"
import { type Entry, keyOf, title, type View } from "../../../lib/records.ts"
import type { Page } from "../../shell/model/pages.ts"

type Link = (page: Page, id?: string) => string

function Identity({ app, detail }: { app: Entry; detail?: string }) {
  const host = typeof app.host === "string" ? app.host : ""
  return (
    <div className="flex min-w-0 items-center gap-3">
      <AppMark app={keyOf(app)} large />
      <div className="min-w-0">
        <h2 className="truncate font-semibold text-sm">
          {detail
            ? <a data-record="" href={detail} className="after:absolute after:inset-0 after:rounded-xl">{title(app)}</a>
            : title(app)}
        </h2>
        <p className="truncate text-xs text-fg-muted">
          {host
            ? (
              <a
                className="relative hover:text-fg hover:underline underline-offset-2"
                href={"https://" + host}
                target="_blank"
                rel="noopener noreferrer"
              >
                {host}
              </a>
            )
            : keyOf(app)}
        </p>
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
        <article
          key={keyOf(app)}
          data-surface="card"
          className="relative grid gap-5 rounded-xl bg-panel p-4 transition-colors hover:bg-hover"
        >
          <div className="flex items-center justify-between gap-2">
            <Identity app={app} detail={href("applications", keyOf(app))} />
            <ChevronRight size={16} className="shrink-0 text-fg-muted" />
          </div>
          <Capabilities app={app} />
          <div className="flex justify-between gap-2 text-xs text-fg-muted">
            <Status row={app} />
            <span>{String(app.version ?? keyOf(app))}</span>
          </div>
        </article>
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
        <div className="ml-auto flex items-center gap-4">
          <Status row={app} />{" "}
          <nav className="flex gap-4 text-xs font-medium text-fg-muted [&_a:hover]:text-fg">
            {(["logs", "traces"] as const).map((page) => (
              <a key={page} className="capitalize" href={props.href(page) + "&app=" + encodeURIComponent(keyOf(app))}>
                {page}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <Capabilities app={app} />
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
    </article>
  )
}

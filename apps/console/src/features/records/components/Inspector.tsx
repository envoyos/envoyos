/**
 * Selected resource, related work and operator controls.
 * @stability unstable
 * @since 0.0.1
 */
import { useQuery } from "@envoyos/react/Requests"
import { Button } from "@envoyos/ui/button"
import { ArrowLeftIcon, ArrowUpRight, X } from "@envoyos/ui/icons"
import { Predicate } from "effect"
import { useEffect, useRef } from "react"

import type { bind } from "../../../lib/atomRegistry.ts"
import type { Page } from "../../shell/model/pages.ts"
import { actions, type Change, labels } from "../model/actions.ts"
import { display, type Entry, fields, title, type View } from "../model/records.ts"
import { ProviderMark } from "./ProviderMark.tsx"
import { RelatedActivity } from "./RelatedActivity.tsx"
import { Status } from "./Status.tsx"

/**
 * Escape returns to the list. Links retain the selected time window.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function Inspector(
  { operator, row, view, href, act, close, fullPage }: {
    fullPage: boolean
    operator: ReturnType<typeof bind>
    row: Entry
    view: View
    href: (page: Page, id?: string) => string
    act: (action: Change["action"], row: Entry) => void
    close: () => void
  }
) {
  const { result, refresh } = useQuery(operator.detail(view))
  const related = result._tag === "Success" ? result.value : []
  const trace = String(row.trace ?? related.find((item) => item.trace)?.trace ?? "").split(":")[0]
  const incident = view.page === "incidents" || view.page === "alerts"
  const buttons = actions(view.page, row)
  const resource = row.resource
  const exit = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    exit.current?.focus()
  }, [view.id])

  return (
    <aside
      className={fullPage
        ? "absolute inset-0 overflow-auto wrap-anywhere bg-bg px-[max(1rem,calc((100%-840px)/2))] pt-3 pb-20"
        : "w-[clamp(310px,30%,430px)] overflow-auto wrap-anywhere border-l border-hairline bg-panel px-5 pb-16 max-[980px]:absolute max-[980px]:inset-y-0 max-[980px]:right-0 max-[980px]:w-[min(100%,400px)] max-[980px]:shadow-overlay"}
      aria-label="Properties"
    >
      <header className="flex items-center justify-between h-11 text-xs text-fg-muted">
        {fullPage ? null : "Properties"}
        <button
          className="flex items-center gap-2 p-1 rounded-[7px] text-fg-muted hover:bg-hover hover:text-ink"
          ref={exit}
          aria-label="Close properties"
          onClick={close}
        >
          {fullPage
            ? (
              <>
                <ArrowLeftIcon size={14} />Back
              </>
            )
            : <X size={16} />}
        </button>
      </header>
      {fullPage && typeof row.provider === "string" && <ProviderMark provider={row.provider} />}
      <h2 className="text-lg font-[550] tracking-tight mt-3 mb-1.5">{title(row)}</h2>
      <Status row={row} />
      {row.failure != null && <p className="text-fg-muted my-2.5 leading-relaxed">{String(row.failure)}</p>}
      <div className="my-4 flex flex-wrap items-center gap-2 text-xs [&_a]:flex [&_a]:items-center [&_a]:gap-1 [&_a:hover]:underline">
        {trace && (
          <a href={href("traces", trace)}>
            View trace <ArrowUpRight size={14} />
          </a>
        )}
        {row.app != null && (
          <a href={href("applications", String(row.app))}>
            Application <ArrowUpRight size={14} />
          </a>
        )}
        {typeof row.run === "string" && (
          <a href={href("runs", row.run)}>
            View run <ArrowUpRight size={14} />
          </a>
        )}
        {Predicate.isObject(resource) && typeof resource.id === "string" && (
          <a
            href={href(
              resource.type === "run" ? "runs" : resource.type === "approval" ? "approvals" : "executions",
              resource.id
            )}
          >
            Open item <ArrowUpRight size={14} />
          </a>
        )}
        {view.page === "runs" && (
          <a href={href("logs")}>
            Logs <ArrowUpRight size={14} />
          </a>
        )}
      </div>
      <div className="flex flex-wrap gap-2 mb-4 empty:hidden">
        {buttons.map((action) => (
          <Button
            key={action}
            variant="secondary"
            disabled={view.page === "accounts" && result._tag !== "Success"}
            onClick={() => act(action, row)}
          >
            {labels[action]}
          </Button>
        ))}
      </div>
      <dl className="py-3 border-y border-hairline [&_div]:grid [&_div]:grid-cols-[36%_1fr] [&_div]:gap-2 [&_div]:text-xs [&_div]:py-1.5 [&_dt]:capitalize [&_dt]:text-fg-muted">
        {fields(row).filter(([key]) => !["failure", "key", "readings"].includes(key)).map(([key, value]) => (
          <div key={key}>
            <dt>{key.replace(/([A-Z])/g, " $1")}</dt>
            <dd>{display(key, value)}</dd>
          </div>
        ))}
      </dl>
      {result._tag === "Initial" && <p role="status" className="py-4 text-fg-muted">Loading activity…</p>}
      {view.page === "workflows" && (
        <div className="mt-5 grid items-start gap-4 lg:grid-cols-2">
          <RelatedActivity
            page="runs"
            view={view}
            href={href}
            operator={operator}
            match={(run) => run.job === row.name}
          />
          <RelatedActivity
            page="schedules"
            view={view}
            href={href}
            operator={operator}
            match={(schedule) => schedule.job === row.name}
          />
        </div>
      )}
      {view.page === "agents" && typeof row.id === "string" && (
        <div className="mt-5">
          <RelatedActivity
            page="agent-runs"
            view={view}
            href={href}
            operator={operator}
            match={(run) => run.agent === row.id}
          />
        </div>
      )}
      {view.page === "storage" && typeof row.app === "string" && (
        <div className="mt-5">
          <RelatedActivity
            page="uploads"
            view={view}
            href={href}
            operator={operator}
            match={(upload) => upload.app === row.app}
          />
        </div>
      )}
      {result._tag === "Failure" && <Button variant="ghost" onClick={refresh}>Retry history</Button>}
      {related.length > 0 && (
        <section>
          <h3 className="font-[520] mt-5 mb-2">
            {incident ? "Notes" : view.page === "accounts" ? "App access" : "Activity"}
          </h3>
          {related.map((entry, i) => (
            <article className="text-xs leading-relaxed text-fg-muted border-b border-hairline py-2.5" key={i}>
              {incident && typeof entry.body === "string"
                ? (
                  <>
                    <time>{display("at", entry.at)}</time>
                    <p className="mt-1 whitespace-pre-wrap text-fg">{entry.body}</p>
                  </>
                )
                : display("", entry)}
              {view.page === "webhooks" && entry.state === "failed" && (
                <Button variant="ghost" onClick={() => act("redeliver", entry)}>Retry delivery</Button>
              )}
            </article>
          ))}
        </section>
      )}
    </aside>
  )
}

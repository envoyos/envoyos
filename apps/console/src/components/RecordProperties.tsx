import { AppLabel } from "@envoyos/react-host/AppLabel"
import { ClockIcon, HashIcon, TagIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Predicate } from "effect"
import { usd } from "../features/intelligence/model/spend.ts"
import { type Page, pages } from "../features/shell/model/pages.ts"
import { display, type Entry, fields, state, title } from "../lib/records.ts"
import type { Screen } from "../providers/ScreenContext.tsx"

export const destinations = new Map<string, Page>([
  ["app", "applications"],
  ["run", "runs"],
  ["approval", "approvals"],
  ["execution", "executions"],
  ["trace", "traces"],
  ["machine", "machines"],
  ["deployment", "deployments"],
  ["workflow", "workflows"],
  ["schedule", "schedules"]
])

/**
 * @stability unstable
 * @since 0.0.1
 */
export function RecordProperties(
  { row, view, href, trace }: Pick<Screen, "view" | "href"> & { row: Entry; trace: string }
) {
  const properties = fields(row).filter(([key, value]) =>
    !["failure", "key", "readings"].includes(key) && !(key === "summary" && typeof value === "string") &&
    !(["title", "name", "label"].includes(key) && value === title(row)) &&
    !(["state", "status"].includes(key) && value === state(row)) &&
    !(view.page === "machines" && ["machineIcon", "advertised", "capacity", "online", "heartbeat"].includes(key))
  )
  if (trace && !row.trace) properties.push(["trace", trace])
  if (trace && view.page === "runs" && row.logs == null) properties.push(["logs", "View logs"])
  if (!properties.length) return null
  return (
    <section className="@container my-5">
      <h3 className="mb-2 text-xs font-medium text-fg-muted">Details</h3>
      <dl className="grid gap-px overflow-hidden rounded-lg border border-hairline bg-hairline @min-[580px]:grid-cols-2">
        {properties.map(([key, value]) => {
          const resource = key === "resource" && Predicate.isObject(value) && typeof value.id === "string" &&
              typeof value.type === "string"
            ? value
            : null
          const kind = resource ? String(resource.type) : key
          const target = key === "logs" && view.page === "runs" ? "logs" : destinations.get(kind)
          const id = resource ? String(resource.id) : typeof value === "string" ? value : ""
          const destination = target && id ? pages.find(([page]) => page === target) : undefined
          const time = typeof value === "number" && value > 1e11 && value <= 8.64e15 &&
            /at$|updated|started|created|expires|heartbeat|finished|occurred/i.test(key)
          const Icon = destination?.[2] ?? (time ? ClockIcon : key === "id" ? HashIcon : TagIcon)
          const label = kind === "app"
            ? "Application"
            : kind === "id"
            ? "ID"
            : kind.replace(/([A-Z])/g, " $1").replaceAll("_", " ")
          return (
            <div
              key={key}
              className="flex min-w-0 flex-col justify-center gap-2 bg-bg px-4 py-4 @min-[580px]:last:odd:col-span-2"
            >
              <dt className="flex items-center gap-1.5 text-xs capitalize text-fg-muted">
                <Icon size={13} />
                {label}
              </dt>
              <dd className="min-w-0 text-[13px]">
                {kind === "trace" && trace ? <Identifier value={trace} href={href("traces", trace)} /> : destination ?
                  (
                    <a
                      className="focus-ring inline-flex max-w-full items-center gap-1.5 rounded-sm font-medium hover:text-accent"
                      href={kind === "logs"
                        ? href("logs") + "&trace=" + encodeURIComponent(trace)
                        : href(destination[0], id)}
                    >
                      {kind === "app" ? <AppLabel app={id} /> : <span>{id}</span>}
                    </a>
                  ) :
                  key === "id" ?
                  <Identifier value={String(value)} /> :
                  time
                  ? (
                    <time
                      dateTime={new Date(value).toISOString()}
                      className="tabular-nums"
                      title={new Date(value).toLocaleString()}
                    >
                      {display(key, value)}
                    </time>
                  )
                  : view.page === "agent-runs" && typeof value === "number" && (key === "cost" || key === "budget")
                  ? usd(value)
                  : display(key, value)}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

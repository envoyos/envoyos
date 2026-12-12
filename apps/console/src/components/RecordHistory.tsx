/**
 * Activity linked to an operator record.
 * @stability unstable
 * @since 0.0.1
 */
import { Button } from "@envoyos/ui/button"

import { display, type Entry, fields, title } from "../lib/records.ts"
import type { Screen } from "../providers/ScreenContext.tsx"
import { Status } from "./Status.tsx"

/**
 * Link historical attempts, bindings and scheduled submissions to their original records.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecordHistory(
  { entries, view: { page }, href, act }: Pick<Screen, "view" | "href" | "act"> & { entries: ReadonlyArray<Entry> }
) {
  const notes = page === "incidents" || page === "alerts"
  const history = entries.filter((item) => fields(item).some(([key]) => !["id", "trace", "key"].includes(key)))

  if (!history.length) return null

  return (
    <section className="my-5">
      <h3 className="mb-3 font-medium">
        {notes ? "Notes" : page === "accounts" ? "App access" : page === "schedules" ? "Scheduled runs" : "Activity"}
      </h3>
      <ol className="ml-1 border-l border-hairline">
        {history.map((item, index) => {
          const time = item.at ?? item.started ?? item.submittedAt ?? item.created
          const heading = item.detail ?? item.subscriber ?? item.operation ?? item.kind ?? item.title ?? item.name ??
            (item.machine ? "Attempt " + item.generation : item.run ? "Run submitted" : title(item))
          const machine = typeof item.machine === "string" && /^[a-f0-9-]{36}$/i.test(item.machine)
            ? item.machine
            : undefined

          return (
            <li key={index} className="relative pl-4 pb-4 last:pb-0 text-xs">
              <span className="absolute top-1 -left-[4.5px] size-2 rounded-full border border-icon-muted bg-bg" />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {!notes && <span className="font-medium">{String(heading)}</span>}
                <Status row={item} />
                {typeof time === "number" && <time className="tabular-nums text-fg-muted">{display("at", time)}</time>}
              </div>
              {notes && typeof item.body === "string" && <p className="mt-1 whitespace-pre-wrap">{item.body}</p>}
              {!notes && (
                <div className="flex flex-wrap gap-x-3 text-fg-muted">
                  {fields(item).filter(([key, value]) =>
                    value !== heading && value !== time &&
                    !["id", "key", "trace", "run", "state", "status", "outcome", "decision", "severity", "generation"]
                      .includes(key)
                  ).map(([key, value]) => (
                    <span key={key} className="mt-1">
                      <span className="capitalize">{key.replace(/([A-Z])/g, " $1")}</span> {display(key, value)}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-3 [&_a]:mt-1 [&_a:hover]:underline">
                {machine && <a href={href("machines", machine)}>View machine</a>}
                {page === "schedules" && typeof item.run === "string" && <a href={href("runs", item.run)}>View run</a>}
                {page === "accounts" && typeof item.id === "string" && (
                  <a href={href("bindings", item.id)}>View app access</a>
                )}
                {page === "webhooks" && item.state === "failed" && (
                  <Button variant="ghost" onClick={() => act("redeliver", item)}>Retry delivery</Button>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

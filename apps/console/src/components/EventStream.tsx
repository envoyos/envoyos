import { AppMark } from "@envoyos/ui/app-label"
import { useScreen } from "../hooks/useScreen.ts"
import { display, type Entry, keyOf, title } from "../lib/records.ts"
import { AppLink } from "./RecordLinks.tsx"

/**
 * Show a human activity timeline and a technical event stream from the same records.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function EventStream({ rows }: { rows: ReadonlyArray<Entry> }) {
  const { href, view } = useScreen()
  const activity = view.page === "activity"
  const groups = Array.groupBy(
    rows,
    (row) =>
      activity && row.occurred
        ? new Date(Number(row.occurred)).toLocaleDateString(undefined, { dateStyle: "long" })
        : "Events"
  )
  const counts = Object.entries(Array.groupBy(rows, title)).sort((a, b) => b[1].length - a[1].length)
  return (
    <div className="px-5 pb-8">
      {!activity && (
        <div className="my-4 grid grid-cols-[repeat(auto-fit,minmax(min(170px,100%),1fr))] gap-4">
          {counts.slice(0, 5).map(([name, items]) => (
            <div key={name} className="min-w-0 text-xs">
              <div className="flex justify-between gap-3 pb-2">
                <code className="truncate" title={name}>{name}</code>
                {items.length}
              </div>
              <div className="h-1 rounded bg-field">
                <div
                  className="h-full rounded bg-accent-solid"
                  style={{ width: 100 * items.length / rows.length + "%" }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      {Object.entries(groups).map(([day, events]) => (
        <section key={day}>
          <h3 className="py-4 text-xs font-medium text-fg-muted">{day} ({events.length})</h3>
          {events.map((row) => (
            <div
              key={keyOf(row)}
              className="relative flex items-center gap-3 rounded-md px-2 py-3 hover:bg-hover focus-within:bg-selected"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-hairline bg-panel text-xs uppercase">
                <AppMark app={String(row.app ?? "system")} />
              </span>
              <div className="min-w-0 flex-1">
                {activity ?
                  <span className="block truncate" data-record="" title={String(row.name)}>{title(row)}</span> :
                  (
                    <a
                      href={href(view.page, keyOf(row))}
                      data-record
                      className="block truncate text-[13px] after:absolute after:inset-0 font-mono"
                    >
                      {title(row)}
                    </a>
                  )}
                <p className="truncate text-xs text-fg-muted">
                  <AppLink app={String(row.app ?? "system")} />{"  "}{[
                    row.resource,
                    row.resourceId,
                    row.revision != null ? "Revision " + String(row.revision) : null
                  ].filter(Boolean).join("  ")}
                </p>
              </div>
              <time className="text-xs text-fg-muted tabular-nums">
                {activity && row.occurred != null
                  ? new Date(Number(row.occurred)).toLocaleTimeString()
                  : display("occurred", row.occurred)}
              </time>
              {!activity && typeof row.trace === "string" && (
                <a href={href("traces", row.trace)} className="relative text-xs hover:underline">Trace</a>
              )}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
import { Array } from "effect"

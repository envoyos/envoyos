/**
 * Activity linked to an operator record.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"

import { useScreen } from "../hooks/useScreen.ts"
import { type DisplayRecord, title } from "../lib/displayRecord.ts"
import { display, fields } from "../lib/displayValue.ts"
import { humanize } from "../lib/humanize.ts"
import { Status } from "./Status.tsx"

/**
 * The entries that say more than their IDs.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function recordedHistory(entries: ReadonlyArray<DisplayRecord>) {
  return entries.filter((item) => fields(item).some(([key]) => !["id", "trace", "key"].includes(key)))
}

/**
 * Link historical attempts, bindings and scheduled submissions to their original records.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecordHistory({ entries }: { entries: ReadonlyArray<DisplayRecord> }) {
  const format = useFormat()
  const { href } = useScreen()
  const history = recordedHistory(entries)

  if (!history.length) return null

  return (
    <section className="my-5">
      <h3 className="mb-3 font-medium">
        Activity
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
                <span className="font-medium">{String(heading)}</span>
                <Status row={item} />
                {typeof time === "number" && (
                  <time className="tabular-nums text-fg-muted">{display("at", time, format)}</time>
                )}
              </div>
              <div className="flex flex-wrap gap-x-3 text-fg-muted">
                {fields(item).filter(([key, value]) =>
                  value !== heading && value !== time &&
                  !["id", "key", "trace", "run", "state", "status", "outcome", "decision", "severity", "generation"]
                    .includes(key)
                ).map(([key, value]) => (
                  <span key={key} className="mt-1">
                    <span>{humanize(key)}</span> {display(key, value, format)}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 [&_a]:mt-1 [&_a:hover]:underline">
                {machine && <a href={href("machines", machine)}>View machine</a>}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

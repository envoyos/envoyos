/**
 * Every recorded field of a trace step.
 * @stability unstable
 * @since 0.0.1
 */
import { useFormat } from "@envoyos/ui/format-provider"
import { Identifier } from "@envoyos/ui/identifier"

import { display } from "../../../lib/displayValue.ts"
import { humanize } from "../../../lib/humanize.ts"

const labels: Readonly<Record<string, string>> = {
  at: "Started",
  durationMs: "Took",
  outcome: "Status",
  app: "Application",
  trace: "Trace ID",
  span: "Step ID",
  parent: "Parent step ID"
}

/**
 * The fields whose name or value contains `query`. IDs can be copied.
 * @internal
 */
export function StepFieldList({ attributes, query }: {
  attributes: ReadonlyArray<readonly [string, unknown]>
  query: string
}) {
  const format = useFormat()
  const search = query.trim().toLowerCase()
  const entries = attributes
    .map(([key, value]) => ({ key, value, label: labels[key] ?? humanize(key), text: display(key, value, format) }))
    .filter(({ key, label, text }) => [key, label, text].join(" ").toLowerCase().includes(search))

  if (!entries.length) return <p className="text-fg-muted">No matching fields</p>

  return (
    <dl className="grid gap-3">
      {entries.map(({ key, value, label, text }) => (
        <div key={key} className="grid min-w-0 gap-0.5">
          <dt className="text-xs text-fg-muted" title={key}>{label}</dt>
          <dd className="min-w-0 wrap-anywhere">
            {key === "at" ?
              (
                <time dateTime={new Date(Number(value)).toISOString()}>
                  {format.dateTime(Number(value), { seconds: true })}
                </time>
              ) :
              /Id$|^(trace|parent|span)$/.test(key)
              ? <Identifier value={String(value)} />
              : text}
          </dd>
        </div>
      ))}
    </dl>
  )
}

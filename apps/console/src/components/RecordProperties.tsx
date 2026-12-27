/**
 * Display resource properties and links to related records.
 * @stability unstable
 * @since 0.0.1
 */
import { AppIdentities, AppLabel } from "@envoyos/react-host/AppLabel"
import { useFormat } from "@envoyos/ui/format-provider"
import { ClockIcon, HashIcon, TagIcon } from "@envoyos/ui/icons"
import { Identifier } from "@envoyos/ui/identifier"
import { Predicate } from "effect"
import { use } from "react"

import { type Page, pageDefinitions } from "../features/shell/model/pages.ts"
import { type DisplayRecord, state, title } from "../lib/displayRecord.ts"
import { display, fields } from "../lib/displayValue.ts"
import { humanize } from "../lib/humanize.ts"
import type { Href } from "../lib/listing.ts"
import { isAccountProvider, providerLabels } from "../lib/providers.ts"
import { StatusValue } from "./Status.tsx"

/**
 * The page that shows each record type, so properties and notifications can link to it.
 * @internal
 */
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

const propertyNames = new Map([
  ["app", "Application"],
  ["at", "Time"],
  ["id", "ID"],
  ["journaled", "Step history recorded"],
  ["retrySafe", "Safe to retry"],
  ["lastUse", "Last used"],
  ["occurred", "Occurred at"],
  ["created", "Created at"],
  ["updated", "Updated at"],
  ["nextAt", "Next run"],
  ["bytes", "Size"]
])

/**
 * A record's fields as a list of labels and values, linking the ones that name another record.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RecordProperties(
  { row, href, trace, shown, units = {}, compact = false }: {
    row: DisplayRecord
    href: Href
    trace: string
    /** The fields to show, in this order. A typed screen passes them, so a new field never shows by accident. */
    shown?: ReadonlyArray<string> | undefined
    /** Numeric fields shown as bytes or US dollars. */
    units?: Readonly<Record<string, "bytes" | "usd">> | undefined
    /** A tight two-column grid, as on the audit log. */
    compact?: boolean
  }
) {
  const format = useFormat()
  const apps = use(AppIdentities)
  const listed = shown
    ? shown.flatMap((key) => row[key] == null ? [] : [[key, row[key]] as [string, unknown]])
    : fields(row)
  const properties = listed.filter(([key, value]) =>
    !["failure", "key", "readings"].includes(key) && !(key === "summary" && typeof value === "string") &&
    !(["title", "name", "label"].includes(key) && value === title(row)) &&
    !(["state", "status", "decision", "severity", "outcome"].includes(key) && value === state(row))
  )

  if (trace && !row.trace) properties.push(["trace", trace])
  if (!properties.length) return null

  return (
    <section className={compact ? "@container mb-4" : "@container my-5"}>
      <h3 className={compact ? "sr-only" : "mb-2 text-xs font-medium text-fg-muted"}>Details</h3>
      <dl className="grid gap-px overflow-hidden rounded-lg border border-hairline bg-hairline @min-[580px]:grid-cols-2">
        {properties.map(([key, value]) => {
          const resource = key === "resource" && Predicate.isObject(value) && typeof value.id === "string" &&
              typeof value.type === "string"
            ? value
            : null
          const kind = resource ? String(resource.type) : key
          const target = destinations.get(kind)
          const id = resource ? String(resource.id) : typeof value === "string" ? value : ""
          const destination = target && id ? target : undefined
          const time = typeof value === "number" && value > 1e11 && value <= 8.64e15 &&
            /at$|updated|started|created|expires|heartbeat|finished|occurred/i.test(key)
          const Icon = destination
            ? pageDefinitions[destination].icon
            : (time ? ClockIcon : key === "id" ? HashIcon : TagIcon)
          const label = propertyNames.get(kind) ?? humanize(kind)

          return (
            <div
              key={key}
              className={compact
                ? "grid min-w-0 items-center gap-1.5 bg-bg px-3 py-2.5 @min-[245px]:grid-cols-[4.75rem_minmax(0,1fr)] @min-[580px]:last:odd:col-span-2"
                : "flex min-w-0 flex-col justify-center gap-2 bg-bg px-4 py-4 @min-[580px]:last:odd:col-span-2"}
            >
              <dt className="flex items-center gap-1.5 text-xs text-fg-muted">
                <Icon size={13} />
                {label}
              </dt>
              <dd className="min-w-0 wrap-anywhere text-[13px]">
                {kind === "trace" && trace ? <Identifier value={trace} href={href("traces", trace)} /> : destination ?
                  (
                    <a
                      className="focus-ring inline-flex max-w-full items-center gap-1.5 rounded-sm font-medium hover:text-accent"
                      href={href(destination, kind === "app" ? apps.get(id)?.slug ?? id : id)}
                    >
                      {kind === "app" ? <AppLabel app={id} /> : <span>{id}</span>}
                    </a>
                  ) :
                  (key === "id" ||
                      typeof value === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value)) ?
                  <Identifier value={String(value)} /> :
                  time
                  ? (
                    <time
                      dateTime={new Date(value).toISOString()}
                      className="tabular-nums"
                      title={format.dateTime(value, { seconds: true })}
                    >
                      {display(key, value, format)}
                    </time>
                  )
                  : typeof value === "number" && (key === "bytes" || units[key] === "bytes")
                  ? <span title={format.number(value) + " bytes"}>{format.bytes(value)}</span>
                  : key === "provider" && typeof value === "string"
                  ? isAccountProvider(value) ? providerLabels.account[value] : humanize(value)
                  : typeof value === "string" && ["health", "state", "status", "decision"].includes(key)
                  ? <StatusValue name={value} />
                  : typeof value === "string" && ["kind", "role", "section", "resource"].includes(key)
                  ? <span title={value}>{humanize(value)}</span>
                  : typeof value === "number" && units[key] === "usd"
                  ? format.money(value, { exact: true })
                  : display(key, value, format)}
              </dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

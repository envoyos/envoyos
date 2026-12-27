/**
 * The columns many lists share, by ID. A feature picks the ones its rows carry, or writes its own.
 * @stability unstable
 * @since 0.0.1
 */
import { Identifier } from "@envoyos/ui/identifier"
import { Progress } from "@envoyos/ui/progress"
import { SkeletonBox } from "@envoyos/ui/skeleton"
import { Schema } from "effect"
import { lazy, Suspense } from "react"

import { useScreen } from "../hooks/useScreen.ts"
import type { Column } from "../lib/collection.ts"
import { type DisplayRecord, state } from "../lib/displayRecord.ts"
import { display } from "../lib/displayValue.ts"
import { humanize } from "../lib/humanize.ts"
import { AppLink } from "./RecordLinks.tsx"
import { statusKind } from "./Status.tsx"

const MetricTrend = lazy(() => import("./MetricTrend.tsx").then(({ MetricTrend }) => ({ default: MetricTrend })))

const appRole = Schema.is(Schema.Struct({ app: Schema.String, role: Schema.String }))

/**
 * A column that reads the field of the same name.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function field<const Id extends string>(
  id: Id,
  label: string,
  options: Omit<Partial<Column<DisplayRecord>>, "id" | "label"> = {}
): Column<DisplayRecord> & { readonly id: Id } {
  return {
    value: (row) => {
      const value = row[id]
      return typeof value === "string" || typeof value === "number" ? value : ""
    },
    ...options,
    id,
    label
  }
}

const identifier = (_: DisplayRecord, caption: string) => caption === "—" ? undefined : <Identifier value={caption} />

function LinkedProfiles({ names }: { names: string }) {
  const { href } = useScreen()
  return (
    <a className="relative inline-flex max-w-72 flex-wrap gap-1 hover:text-fg" href={href("models")}>
      {names.split(", ").map((name) => <span className="rounded-md bg-field px-1.5 py-0.5" key={name}>{name}</span>)}
    </a>
  )
}

function TraceLink({ trace }: { trace: string }) {
  const { href } = useScreen()
  return <Identifier value={trace} href={href("traces", trace.split(":")[0])} />
}

const columns = [
  {
    id: "status",
    label: "Status",
    value: (row) =>
      state(row) ||
      (typeof row.enabled === "boolean"
        ? row.enabled ? "Enabled" : "Disabled"
        : typeof row.ready === "boolean"
        ? row.ready ? "Ready" : "Unavailable"
        : "")
  },
  field("app", "App", {
    render: (row) => typeof row.app === "string" ? <AppLink app={row.app} /> : undefined
  }),
  field("provider", "Provider"),
  // Accounts, bindings, operations and webhooks name an account's provider, which reads differently from a model's.
  { ...field("provider", "Provider"), id: "accountProvider" },
  field("risk", "Risk"),
  field("dependents", "Used by"),
  field("rejected", "Rejected"),
  field("rates", "Pricing"),
  field("rotatedAt", "Rotated"),
  field("held", "Reserved"),
  field("resetTime", "Next reset"),
  field("linkedProfiles", "Model profiles", {
    render: (_, caption) => caption === "—" ? undefined : <LinkedProfiles names={caption} />
  }),
  field("urgency", "Priority"),
  field("category", "Category"),
  field("kind", "Kind"),
  field("section", "Section"),
  field("role", "Role"),
  field("version", "Version", {
    render: (_, caption) =>
      caption === "—" ? undefined : <span className="font-mono text-[11px]">v{caption.replace(/^v/, "")}</span>
  }),
  field("region", "Region"),
  field("environment", "Environment"),
  field("service", "Service"),
  field("job", "Workflow"),
  field("operation", "Operation"),
  field("source", "Source"),
  field("host", "Host"),
  field("updated", "Updated"),
  field("created", "Created"),
  field("at", "Time"),
  field("occurred", "Occurred"),
  field("started", "Started"),
  field("finished", "Finished"),
  field("expires", "Expires"),
  field("detected", "Detected"),
  field("next", "Next run"),
  field("durationMs", "Duration", { group: false }),
  field("progress", "Progress", {
    group: false,
    format: (value, format) => typeof value === "number" ? format.percent(value / 100) : String(value),
    render: (row, caption) => {
      if (typeof row.progress !== "number") return

      const kind = statusKind(state(row))
      // Only a running task fills with the accent; a finished one shows its outcome, and a held one stays grey.
      const tone = kind === "failed"
        ? "danger"
        : kind === "success"
        ? "valid"
        : kind === "running" || kind === "progress"
        ? "accent"
        : "neutral"
      return (
        <span className="flex items-center gap-2 tabular-nums">
          <Progress className="w-16" aria-label="Progress" size="sm" value={row.progress} tone={tone} />
          {caption}
        </span>
      )
    }
  }),
  {
    id: "measurement",
    label: "Value",
    group: false,
    value: (row) => {
      if (!row.freshness && typeof row.value !== "number" && !row.values) return ""
      if (row.freshness === "unavailable") return "—"
      if (row.values) {
        return Object.entries(row.values).map(([name, value]) => humanize(name) + " " + String(value)).join(", ")
      }

      return row.value == null ? "" : typeof row.value === "number" ? row.value : String(row.value)
    },
    format: (value, format, row) =>
      row.values
        ? Object.entries(row.values).map(([name, item]) => humanize(name) + " " + display(name, item, format)).join(
          ", "
        )
        : display("value", value, format),
    render: (row, caption) => (
      <span className="flex items-center gap-4 tabular-nums">
        {caption}
        <span className="w-28 [&_svg]:mt-0">
          <Suspense
            fallback={
              <span role="status" aria-label="Loading trend" className="mt-3 flex h-10 items-center">
                <SkeletonBox width="100%" height={40} />
              </span>
            }
          >
            <MetricTrend row={row} />
          </Suspense>
        </span>
      </span>
    )
  },
  field("concurrency", "Concurrency"),
  field("heartbeat", "Heartbeat"),
  field("collectedAt", "Last updated"),
  field("nextAt", "Next run"),
  field("trace", "Trace", {
    group: false,
    render: (row) => typeof row.trace === "string" && row.trace ? <TraceLink trace={row.trace} /> : undefined
  }),
  field("scope", "Scope"),
  field("group", "Group"),
  field("period", "Period"),
  field("audience", "Audience"),
  field("guestId", "Guest ID", { render: identifier }),
  field("purpose", "Purpose"),
  field("access", "Access"),
  field("changes", "Changes"),
  field("clientName", "Client"),
  field("preference", "Preference"),
  field("capacity", "Slots"),
  field("bytes", "Size"),
  field("requests", "Requests"),
  field("tokens", "Tokens"),
  field("limit", "Limit"),
  field("used", "Used", {
    render: (row, caption) =>
      typeof row.utilization === "number"
        ? (
          <span className="flex items-center gap-2 tabular-nums">
            <Progress size="sm" className="w-20" value={row.utilization} aria-label="Budget used" />
            {caption}
          </span>
        )
        : undefined
  }),
  field("remaining", "Remaining"),
  field("alert", "Alert"),
  field("perRun", "Per run"),
  field("perRequest", "Per request"),
  field("count", "Count"),
  field("revision", "Revision"),
  field("model", "Model"),
  field("modelRole", "Model role"),
  field("context", "Context"),
  field("maxTokens", "Output"),
  {
    id: "apps",
    label: "Apps",
    value: (row) => Array.isArray(row.apps) ? row.apps.join(", ") : "",
    render: (row) =>
      Array.isArray(row.apps) && row.apps.length
        ? <span className="flex flex-wrap gap-2">{row.apps.map((app) => <AppLink key={app} app={String(app)} />)}</span>
        : undefined
  },
  {
    id: "roles",
    label: "App roles",
    value: (row) =>
      Array.isArray(row.roles) ? row.roles.filter(appRole).map(({ app, role }) => app + " / " + role).join(", ") : "",
    render: (row) =>
      Array.isArray(row.roles) && row.roles.length
        ? (
          <span className="grid gap-1">
            {row.roles.filter(appRole).map(({ app, role }) => (
              <span key={app + "/" + role} className="flex items-center gap-1.5">
                <AppLink app={app} />
                <span className="text-fg-subtle">/</span>
                <span title={role}>{humanize(role)}</span>
              </span>
            ))}
          </span>
        )
        : undefined
  },
  {
    id: "modes",
    label: "Modes",
    value: (row) => Array.isArray(row.modes) ? row.modes.join(", ") : "",
    render: (row) =>
      Array.isArray(row.modes)
        ? (
          <span className="flex flex-wrap gap-1">
            {row.modes.map((mode) => (
              <span key={String(mode)} className="rounded-md bg-field px-1.5 py-0.5 text-[11px] capitalize">
                {String(mode)}
              </span>
            ))}
          </span>
        )
        : undefined
  },
  field("checked", "Checked"),
  {
    id: "cooldown",
    label: "Next retry",
    value: (row) => typeof row.cooldown === "number" && row.cooldown > Date.now() ? row.cooldown : ""
  },
  field("lastUse", "Last used"),
  field("target", "Target"),
  field("connectedTo", "Connected to"),
  field("resource", "Resource"),
  field("resourceId", "Resource ID", { group: false, render: identifier }),
  field("correlation", "Correlation ID", { group: false, render: identifier }),
  field("causation", "Causation ID", { group: false, render: identifier })
] as const satisfies ReadonlyArray<Column<DisplayRecord>>

/**
 * IDs of the shared columns.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type StandardColumn = typeof columns[number]["id"]

// Columns computed from several fields. `status` reads whichever state field a row has.
type Computed<Row> =
  | "status"
  | (Extract<keyof Row, "provider"> extends never ? never : "accountProvider")
  | (Extract<keyof Row, "value" | "values" | "freshness"> extends never ? never : "measurement")

const byId = new Map<string, Column<DisplayRecord>>(columns.map((column) => [column.id, column]))

/**
 * The shared columns with these IDs, in this order. Each ID must name a field of `Row`, so a list never offers a
 * column its rows cannot fill.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function standardColumns<Row extends DisplayRecord>(
  ids: ReadonlyArray<StandardColumn & (keyof Row | Computed<Row>)>
): ReadonlyArray<Column<Row>> {
  return ids.flatMap((id) => byId.get(id) ?? [])
}

const eventOnly = new Set<string>(["resource", "resourceId", "correlation", "causation"])

/**
 * Every shared column but the event links and `accountProvider`, in the order lists show them. For rows that carry
 * fields beyond their schema, whose properties the server decides. `accountProvider` reads the same field as
 * `provider`, so only account lists name it, by ID.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sharedColumns: ReadonlyArray<Column<DisplayRecord>> = columns.filter(({ id }) =>
  !eventOnly.has(id) && id !== "accountProvider"
)

/**
 * The links of an event to its resource and to the events around it.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const eventColumns: ReadonlyArray<Column<DisplayRecord>> = columns.filter(({ id }) => eventOnly.has(id))

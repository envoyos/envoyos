/**
 * How the usage page lists its groups and its newest requests.
 * @stability unstable
 * @since 0.0.1
 */
import type { RequestRecord } from "@envoyos/protocol/AIBudgets"
import { IllustrationAnalytics } from "@envoyos/ui/illustrations/workspace"

import { field, standardColumns } from "../../../components/columns.tsx"
import { AppLink } from "../../../components/RecordLinks.tsx"
import type { Column } from "../../../lib/collection.ts"
import type { Listing } from "../../../lib/listing.ts"
import { providerLabel } from "../../../lib/providers.ts"
import { ProviderName } from "../components/ProviderName.tsx"
import { usageLabel } from "./spend.ts"
import type { UsageShare } from "./usage.ts"

/**
 * One group's totals. `app` is set when the group is an app, so its name shows the app's icon.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type UsageGroupRow = UsageShare & { readonly name: string; readonly app?: string }

/**
 * One request, with the names its cells show.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type RequestRow = typeof RequestRecord.Type & {
  readonly name: string
  readonly agentName: string
  readonly tokens: number
  readonly durationMs?: number
}

// A column of US dollars. Filters and groups compare the formatted amount.
function dollars<Row extends object>(
  id: string,
  label: string,
  amount: (row: Row) => number | null
): Column<Row> {
  return {
    id,
    label,
    group: false,
    value: (row) => amount(row) ?? "",
    format: (value, format) => typeof value === "number" ? format.money(value, { exact: true }) : String(value)
  }
}

/**
 * Every count of each app, model or other group.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const usageList: Listing<UsageGroupRow> = {
  columns: [
    dollars("cost", "Cost", (row) => row.cost),
    field("requests", "Requests"),
    field("input", "Tokens sent"),
    field("output", "Tokens received"),
    field("cached", "Tokens from cache"),
    dollars("outstanding", "Held", (row) => row.outstanding)
  ] as ReadonlyArray<Column<UsageGroupRow>>,
  title: (row) => row.name,
  Label: ({ row, fallback }) => row.app ? <AppLink app={row.app} /> : fallback,
  key: "usage-groups",
  empty: { artwork: IllustrationAnalytics }
}

/**
 * The newest requests, one row each.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const requestList: Listing<RequestRow> = {
  columns: [
    ...standardColumns<RequestRow>(["status"]),
    { id: "role", label: "Task", value: (row) => row.role ? usageLabel("role", row.role) : "" },
    {
      id: "model",
      label: "Model",
      value: (row) => row.model,
      render: (row) => <ProviderName provider={row.provider}>{row.model}</ProviderName>
    },
    ...standardColumns<RequestRow>(["started", "tokens"]),
    dollars("cost", "Cost", (row) => row.cost),
    { id: "agent", label: "Agent", value: (row) => row.agentName },
    { id: "provider", label: "Provider", value: (row) => providerLabel("model", row.provider) },
    ...standardColumns<RequestRow>(["finished", "durationMs"]),
    dollars("reserved", "Held", (row) => row.cost === null ? row.reserved : null)
  ],
  title: (row) => row.name,
  heading: "App",
  Label: ({ row }) => <AppLink app={row.app} />,
  hidden: ["agent", "provider", "finished", "durationMs", "reserved"],
  placeholder: "Search requests",
  key: "usage-requests",
  empty: { artwork: IllustrationAnalytics, title: "No requests yet" }
}

/**
 * How the intelligence lists and records show their rows.
 * @stability unstable
 * @since 0.0.1
 */
import { defaultFormatSettings, makeFormat } from "@envoyos/ui/format"
import { IllustrationPeople } from "@envoyos/ui/illustrations/identity"
import { IllustrationCompute } from "@envoyos/ui/illustrations/infrastructure"
import { IllustrationBilling, IllustrationProcessing } from "@envoyos/ui/illustrations/lifecycle"
import { IllustrationAnalytics, IllustrationTerminal } from "@envoyos/ui/illustrations/workspace"

import { field, sharedColumns } from "../../../components/columns.tsx"
import type { Column } from "../../../lib/collection.ts"
import { type DisplayRecord, title } from "../../../lib/displayRecord.ts"
import { humanize } from "../../../lib/humanize.ts"
import { type Listing, opens, type RecordView } from "../../../lib/listing.ts"
import { UsageAppLabel } from "../components/UsageAppLabel.tsx"

// Listings are module values built outside React, so they format with the default settings.
const format = makeFormat(defaultFormatSettings)

// A column whose numbers are US dollars. Filters and groups compare the formatted amount.
function dollars(column: Column<DisplayRecord>): Column<DisplayRecord> {
  return {
    ...column,
    value: (row) => {
      const value = column.value(row)

      return typeof value === "number" ? format.money(value, { exact: true }) : value
    }
  }
}

const spendColumns = sharedColumns.map((column) => column.id === "limit" ? dollars(column) : column)

/**
 * The provider list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const providerList: Listing<DisplayRecord> = {
  columns: sharedColumns,
  empty: { artwork: IllustrationCompute, guidance: "Add a provider to make its models available for profiles." }
}

const list = (value: unknown) => Array.isArray(value) ? value : []

/**
 * The profile list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const profileList: Listing<DisplayRecord> = {
  columns: sharedColumns,
  hidden: ["revision", "rates", "context", "maxTokens", "apps", "roles", "modes"],
  keywords: (row) => [
    row.model,
    list(row.apps).join(", "),
    list(row.roles).map((item) => item.app + " / " + item.role).join(", ")
  ],
  empty: {
    artwork: IllustrationCompute,
    guidance: "Connect a provider, then create a profile for the model you want to use."
  }
}

/**
 * The agent list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const agentList: Listing<DisplayRecord> = {
  columns: sharedColumns,
  hidden: ["revision"],
  empty: { artwork: IllustrationPeople, guidance: "Create an agent or start with an app template." }
}

/**
 * The agent run list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const agentRunList: Listing<DisplayRecord> = {
  columns: sharedColumns,
  link: opens("agent-runs"),
  empty: { artwork: IllustrationProcessing }
}

/**
 * The agent run record view.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const agentRunRecord: RecordView<DisplayRecord> = { units: { cost: "usd", budget: "usd" } }

/**
 * The budget list.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const budgetList: Listing<DisplayRecord> = {
  columns: spendColumns,
  empty: {
    artwork: IllustrationBilling,
    guidance: "Add a spending limit for an app or share one across applications."
  }
}

/**
 * The MCP clients, sessions, catalog and activity lists share one page.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const mcpList: Listing<DisplayRecord> = {
  // A client's mode for changes follows the apps it reaches.
  columns: sharedColumns.flatMap((column) => column.id === "app" ? [column, field("changes", "Changes")] : [column]),
  name: (row) => row.section === "Tools" ? humanize(title(row)) : title(row),
  // Every MCP list keeps the actions column, so the lists on the page line up. Clients and sessions fill it.
  actions: () => null,
  placeholder: "Search MCP",
  empty: {
    artwork: IllustrationTerminal,
    title: "No MCP clients yet",
    guidance: "Add a client to let an AI tool use selected app actions."
  }
}

const usageColumns = [
  ...spendColumns,
  dollars(field("cost", "Cost")),
  dollars(field("outstanding", "Reserved")),
  field("input", "Input"),
  field("output", "Output"),
  field("cached", "Cached"),
  field("agent", "Agent")
]

/**
 * Spend grouped by app, model or provider.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const usageList: Listing<DisplayRecord> = {
  columns: usageColumns,
  Label: UsageAppLabel,
  empty: { artwork: IllustrationAnalytics, guidance: "Token counts and costs appear after the first model request." }
}

/**
 * The newest requests, one row each. Most columns start hidden, so the list reads as a log.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const requestList: Listing<DisplayRecord> = {
  ...usageList,
  hidden: ["app", "provider", "role", "finished", "durationMs", "outstanding", "input", "output", "cached", "agent"]
}

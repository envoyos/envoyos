/**
 * Shared PostgreSQL connections, size, migrations and table ownership.
 * @stability unstable
 * @since 0.0.1
 */
import type { panelSummary } from "@envoyos/protocol/Telemetry"
import { useFormat } from "@envoyos/ui/format-provider"

import { Breakdown } from "../../../components/Breakdown.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { bytes } from "../../../lib/collection.ts"
import { measurementName } from "../../observability/model/measurements.ts"

const labels: Record<string, string> = {
  database_migrations_applied: "Applied migrations",
  database_runtime_owned_tables: "Tables Core manages",
  database_waiting_locks: "Queries waiting on a lock",
  database_size_bytes: "Core database size"
}

const pool = new Set([
  "database_pool_utilization_percent",
  "Active connections",
  "Pool limit",
  "database_connections",
  "database_connection_limit"
])

/**
 * The connection pool as a breakdown, then every other reading as a card.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DatabaseReadings({ summary }: { summary: typeof panelSummary.Type }) {
  const format = useFormat()
  const { values, freshness, scope, collectedAt } = summary
  const used = values["Active connections"] ?? values.database_connections ?? 0
  const limit = values["Pool limit"] ?? values.database_connection_limit ?? 0
  const items = Object.entries(values).filter(([name]) => !pool.has(name)).map(([name, value]) => ({
    key: name,
    name: labels[name] ?? measurementName(name),
    freshness,
    scope,
    collectedAt,
    exactValue: name === "database_size_bytes" ? format.number(value) + " bytes" : undefined,
    value: name === "database_size_bytes" ? bytes(value) : value
  }))

  return (
    <>
      {freshness !== "unavailable" && (
        <Breakdown label="PostgreSQL connections" groups={[["Connected", used], ["Available", limit - used]]} />
      )}
      <StatGrid items={items} />
      {(values.database_runtime_owned_tables ?? 0) > 0 && (
        <p role="alert" className="mx-3 text-warning-fg @min-[720px]:mx-[22px]">
          Review table ownership. The runtime role should only have data access.
        </p>
      )}
    </>
  )
}

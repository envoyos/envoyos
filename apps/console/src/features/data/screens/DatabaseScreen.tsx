import { Breakdown } from "../../../components/Breakdown.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { bytes } from "../../../lib/collection.ts"
import { ApplicationDatabases } from "../components/ApplicationDatabases.tsx"

/** @stability unstable */
export function DatabaseScreen() {
  const { rows, operator } = useScreen()
  const values = Object.fromEntries(
    rows.filter((row) => row.freshness !== "unavailable").map((row) => [String(row.name), Number(row.value)])
  )
  const used = values["Active connections"] ?? values.database_connections
  const limit = values["Pool limit"] ?? values.database_connection_limit
  const labels: Record<string, string> = {
    database_migrations_applied: "Applied migrations",
    database_runtime_owned_tables: "Tables owned by the runtime role",
    database_waiting_locks: "Pending locks",
    database_size_bytes: "Core database size"
  }
  const items = rows.filter((row) =>
    ![
      "database_pool_utilization_percent",
      "Active connections",
      "Pool limit",
      "database_connections",
      "database_connection_limit"
    ].includes(String(row.name))
  ).map((row) => ({
    ...row,
    exactValue: row.name === "database_size_bytes" && typeof row.value === "number"
      ? row.value.toLocaleString() + " bytes"
      : undefined,
    name: labels[String(row.name)] ?? row.name,
    value: row.name === "database_size_bytes" && typeof row.value === "number" ? bytes(row.value) : row.value
  }))
  return (
    <>
      {!operator.preview && <ApplicationDatabases />}
      <Breakdown label="PostgreSQL connections" groups={[["Connected", used], ["Available", limit - used]]} />
      <StatGrid items={items} />
      {values.database_runtime_owned_tables > 0 && (
        <p role="alert" className="mx-3 text-warning-fg @min-[720px]:mx-[22px]">
          Review table ownership. The runtime role should only have data access.
        </p>
      )}
    </>
  )
}

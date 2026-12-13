import { Breakdown } from "../../../components/Breakdown.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/** @stability unstable */
export function DatabaseScreen() {
  const { rows } = useScreen()
  const values = Object.fromEntries(rows.map((row) => [String(row.name), Number(row.value)]))
  const used = values["Active connections"] ?? values.database_pool_utilization_percent
  const limit = values["Pool limit"] ?? 100
  return (
    <>
      <Breakdown
        label={values["Pool limit"] ? "Connection pool" : "Connection pool utilization (%)"}
        groups={[["Active", used], ["Available", limit - used]]}
      />
      <StatGrid />
    </>
  )
}

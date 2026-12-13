import { Breakdown } from "../../../components/Breakdown.tsx"
import { StatGrid } from "../../../components/StatGrid.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SearchScreen() {
  const { rows } = useScreen()
  const counters = Object.fromEntries(rows.map((row) => [String(row.name), Number(row.value)]))
  const { documents, covered } = counters

  return (
    <>
      <Breakdown label="Embedding coverage" groups={[["Indexed", covered], ["Remaining", documents - covered]]} />
      <StatGrid />
    </>
  )
}

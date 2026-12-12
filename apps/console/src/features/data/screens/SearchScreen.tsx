import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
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
    <ResourceList layout="metrics" caption={(row) => [row.source]}>
      <Breakdown label="Embedding coverage" groups={[["Indexed", covered], ["Remaining", documents - covered]]} />
    </ResourceList>
  )
}

import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachinesScreen() {
  const { rows } = useScreen()
  const online = rows.filter((row) => row.online)
  const draining = online.filter((row) => row.draining).length

  return (
    <ResourceList layout="catalog" caption={(row) => [row.app]}>
      <Breakdown
        label="Worker availability"
        groups={[
          ["Online", online.length - draining],
          ["Draining", draining],
          ["Offline", rows.length - online.length]
        ]}
      />
    </ResourceList>
  )
}

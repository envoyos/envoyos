import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function IncidentsScreen() {
  const { rows } = useScreen()
  const resolved = rows.filter((row) => row.resolved).length
  const acknowledged = rows.filter((row) => !row.resolved && row.acknowledged).length

  return (
    <ResourceList layout="timeline" caption={(row) => [row.app, row.severity]}>
      <Breakdown
        label="Incident response"
        groups={[
          ["Open", rows.length - resolved - acknowledged],
          ["Acknowledged", acknowledged],
          ["Resolved", resolved]
        ]}
      />
    </ResourceList>
  )
}

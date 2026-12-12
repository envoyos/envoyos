import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { state } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function GuestsScreen() {
  const { rows } = useScreen()
  const statuses = rows.map(state)
  const revoked = statuses.filter((status) => status === "Revoked").length
  const expired = statuses.filter((status) => status === "Expired").length
  const confirmed = statuses.filter((status) => status === "Active").length

  return (
    <ResourceList layout="messages" caption={(row) => [row.role, row.app]}>
      <Breakdown
        label="Listed invitations"
        groups={[
          ["Confirmed", confirmed],
          ["Pending", rows.length - confirmed - expired - revoked],
          ["Expired", expired],
          ["Revoked", revoked]
        ]}
      />
    </ResourceList>
  )
}

import { Breakdown } from "../../../components/Breakdown.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { state } from "../../../lib/records.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SharesScreen() {
  const { rows } = useScreen()
  const statuses = rows.map(state)
  const revoked = statuses.filter((status) => status === "Revoked").length
  const expired = statuses.filter((status) => status === "Expired").length

  return (
    <ResourceList layout="messages" caption={(row) => [row.audience, row.app]}>
      <Breakdown
        label="Listed shares"
        groups={[["Current", rows.length - revoked - expired], ["Expired", expired], ["Revoked", revoked]]}
      />
    </ResourceList>
  )
}

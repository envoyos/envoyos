/**
 * Agent details for the selected record.
 * @stability unstable
 * @since 0.0.1
 */
import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function AgentScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return <RelatedActivity {...screen} page="agent-runs" match={(run) => run.agent === row.id} />
}

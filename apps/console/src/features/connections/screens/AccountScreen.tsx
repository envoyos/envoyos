/**
 * Account details for the selected record.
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
export function AccountScreen() {
  const screen = useScreen()
  const row = screen.selected

  if (!row) return null

  return <RelatedActivity {...screen} page="executions" match={(request) => request.connection === row.id} />
}

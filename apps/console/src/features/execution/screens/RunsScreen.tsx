/**
 * Runs view.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/**
 * Show execution volume with run history.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunsScreen() {
  const screen = useScreen()
  return <Collection {...screen} />
}

/**
 * Applications view.
 * @stability unstable
 * @since 0.0.1
 */
import { useScreen } from "../../shell/screens/Screen.tsx"
import { ApplicationGrid, ApplicationScreen } from "../components/Applications.tsx"
import { Collection } from "../components/Collection.tsx"

/**
 * Resolve both the inventory and a registered application.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationsScreen() {
  const screen = useScreen()
  if (screen.selected) return <ApplicationScreen {...screen} app={screen.selected} />
  return <Collection {...screen}>{(rows) => <ApplicationGrid rows={rows} href={screen.href} />}</Collection>
}

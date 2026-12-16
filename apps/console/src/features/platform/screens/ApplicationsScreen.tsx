/**
 * Applications view.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { ApplicationHost } from "../components/ApplicationHost.tsx"
import { ApplicationScreen } from "../components/Applications.tsx"

/**
 * Resolve both the inventory and a registered application.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ApplicationsScreen() {
  const screen = useScreen()
  if (screen.selected) return <ApplicationScreen {...screen} app={screen.selected} />
  return (
    <>
      {!screen.operator.preview && <ApplicationHost />}
      <Collection {...screen} />
    </>
  )
}

/**
 * Runs view.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import RunVolume from "../components/RunVolume.tsx"

/**
 * Show execution volume with run history.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunsScreen() {
  const screen = useScreen()
  return (
    <>
      {screen.rows.length > 0 && <RunVolume rows={screen.rows} />}
      <Collection {...screen} />
    </>
  )
}

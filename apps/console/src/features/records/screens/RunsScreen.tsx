/**
 * Runs view.
 * @stability unstable
 * @since 0.0.1
 */
import { useScreen } from "../../shell/screens/Screen.tsx"
import { Collection } from "../components/Collection.tsx"
import { Queues } from "../components/Queues.tsx"
import RunVolume from "../components/RunVolume.tsx"

/**
 * Show execution volume with run history or queue lanes.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RunsScreen({ queues = false }: { queues?: boolean }) {
  const screen = useScreen()
  return (
    <>
      {screen.rows.length > 0 && <RunVolume rows={screen.rows} />}
      {queues
        ? <Collection {...screen}>{(rows) => <Queues rows={rows} link={(id) => screen.href("runs", id)} />}</Collection>
        : <Collection {...screen} />}
    </>
  )
}

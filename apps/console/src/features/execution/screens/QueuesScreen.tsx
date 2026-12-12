/**
 * Queue lanes.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { Queues } from "../components/Queues.tsx"
import RunVolume from "../components/RunVolume.tsx"

/**
 * Group waiting and active runs by execution stage.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueuesScreen() {
  const screen = useScreen()
  return (
    <>
      {screen.rows.length > 0 && <RunVolume rows={screen.rows} />}
      <Collection {...screen}>{(rows) => <Queues rows={rows} link={(id) => screen.href("runs", id)} />}</Collection>
    </>
  )
}

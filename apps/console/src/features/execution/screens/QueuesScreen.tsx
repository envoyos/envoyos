/**
 * Queue lanes.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

import { WorkerPolicies } from "../components/WorkerPolicies.tsx"

/**
 * Show waiting and active runs.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueuesScreen() {
  const screen = useScreen()
  return (
    <>
      <WorkerPolicies />
      <Collection {...screen} />
    </>
  )
}

/**
 * Queue lanes.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { queuedRunsAtom } from "../atoms/runs.ts"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { QueueRows } from "../components/QueueRows.tsx"
import { RunVolume } from "../components/RunVolume.tsx"
import { WorkerPolicies } from "../components/WorkerPolicies.tsx"
import { queueList } from "../model/listings.ts"

/**
 * Show waiting and active runs, each with its own actions, and the worker policy of each app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueuesScreen() {
  return (
    <>
      <QueryState atom={queuedRunsAtom} name="queues" pending={<ExecutionSkeleton />}>
        {(runs) => (
          <Collection
            listing={queueList}
            rows={runs}
            next={null}
            summary={(filters) => <RunVolume runs={runs} queue {...filters} />}
          >
            {(records) => <QueueRows runs={records} />}
          </Collection>
        )}
      </QueryState>
      <WorkerPolicies />
    </>
  )
}

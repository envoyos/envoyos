/**
 * Queue lanes.
 * @stability unstable
 * @since 0.0.1
 */
import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { queuedRunsAtom } from "../atoms/runs.ts"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { QueueRows } from "../components/QueueRows.tsx"
import { RunVolume } from "../components/RunVolume.tsx"
import { WorkerPolicies } from "../components/WorkerPolicies.tsx"

/**
 * Show waiting and active runs, each with its own actions, and the worker policy of each app.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueuesScreen() {
  const screen = useScreen()

  return (
    <>
      <QueryState atom={queuedRunsAtom} name="queues" pending={<ExecutionSkeleton />}>
        {(runs) => {
          const byId = new Map(runs.map((run) => [run.id, run]))
          return (
            <Collection
              {...screen}
              rows={runs}
              next={null}
              summary={(filters) => <RunVolume runs={runs} queue {...filters} />}
            >
              {(records) => <QueueRows runs={records.flatMap((record) => byId.get(String(record.id)) ?? [])} />}
            </Collection>
          )
        }}
      </QueryState>
      <WorkerPolicies />
    </>
  )
}

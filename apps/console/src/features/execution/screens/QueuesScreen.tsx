/**
 * Queue lanes.
 * @stability unstable
 * @since 0.0.1
 */
import { useSearch } from "@tanstack/react-router"

import { Collection } from "../../../components/Collection.tsx"
import { QueryState } from "../../../components/QueryState.tsx"
import { queuedRunsAtom } from "../atoms/runs.ts"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { QueueRows } from "../components/QueueRows.tsx"
import { RunVolume } from "../components/RunVolume.tsx"
import { WorkerPolicies } from "../components/WorkerPolicies.tsx"
import { queueList } from "../model/listings.ts"

/**
 * Show waiting and active runs one server page at a time, each with its own actions, and how each
 * app's background jobs run.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function QueuesScreen() {
  const { before = "" } = useSearch({ from: "/_app/queues" })

  return (
    <>
      <QueryState atom={queuedRunsAtom(before)} name="queues" pending={<ExecutionSkeleton />}>
        {({ items, next }) => (
          <Collection
            listing={queueList}
            rows={items}
            next={next}
            summary={(filters) => <RunVolume runs={items} queue more={next !== null} {...filters} />}
          >
            {(records) => <QueueRows runs={records} />}
          </Collection>
        )}
      </QueryState>
      <WorkerPolicies />
    </>
  )
}

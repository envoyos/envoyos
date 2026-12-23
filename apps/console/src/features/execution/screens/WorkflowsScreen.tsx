/**
 * Workflows, with the open one beside the list.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"
import { AsyncResult, Atom } from "effect/reactivity"

import { QueryState } from "../../../components/QueryState.tsx"
import { ResourceList } from "../../../components/ResourceList.tsx"
import { jobsAtom } from "../atoms/jobs.ts"
import { ExecutionSkeleton } from "../components/ExecutionSkeleton.tsx"
import { workflowList, workflowRecord } from "../model/listings.ts"

// A job has no history of its own. Its runs and schedules render in the detail route.
const noHistory = Atom.make(AsyncResult.success<ReadonlyArray<never>>([]))

/**
 * Every job an app declares.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkflowsScreen() {
  const params = useParams({ strict: false })

  return (
    <QueryState atom={jobsAtom} name="workflows" pending={<ExecutionSkeleton />}>
      {(jobs) => (
        <ResourceList
          listing={workflowList}
          record={workflowRecord}
          rows={jobs}
          next={null}
          selected={jobs.find((job) => job.app === params.app && job.name === params.job)}
          related={noHistory}
          controls={null}
        />
      )}
    </QueryState>
  )
}

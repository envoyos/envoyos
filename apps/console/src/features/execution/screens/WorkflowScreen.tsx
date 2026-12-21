/**
 * Workflow details for the open job.
 * @stability unstable
 * @since 0.0.1
 */
import { useAtomValue } from "@envoyos/react/Runtime"
import { useParams } from "@tanstack/react-router"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"

import { RelatedActivity } from "../../../components/RelatedActivity.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import { jobsAtom } from "../atoms/jobs.ts"
import { ExecutionRows } from "../components/ExecutionRows.tsx"

/**
 * The job's recent runs and its schedules. The parent route renders the job list and its states.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function WorkflowScreen() {
  const screen = useScreen()
  const { jobName } = useParams({ from: "/_app/workflows/$jobName" })
  const jobs = Option.getOrElse(AsyncResult.value(useAtomValue(jobsAtom)), () => [])
  const job = jobs.find(({ name }) => name === jobName)

  if (!job) return null

  const sameJob = (row: { readonly job?: unknown; readonly app?: unknown }) =>
    row.job === job.name && (!job.app || row.app === job.app)
  return (
    <div className="grid min-w-0 gap-4">
      <RelatedActivity
        {...screen}
        page="runs"
        renderRows={(rows) => <ExecutionRows kind="runs" rows={rows} app={job.app} />}
        match={sameJob}
      />
      <RelatedActivity
        {...screen}
        page="schedules"
        renderRows={(rows) => <ExecutionRows kind="schedules" rows={rows} app={job.app} />}
        match={sameJob}
      />
    </div>
  )
}

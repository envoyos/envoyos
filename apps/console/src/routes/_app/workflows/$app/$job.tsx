/**
 * One workflow: its job, runs and schedules.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../../components/RouteFailure.tsx"
import { jobsAtom } from "../../../../features/execution/atoms/jobs.ts"
import { runsAtom } from "../../../../features/execution/atoms/runs.ts"
import { schedulesAtom } from "../../../../features/execution/atoms/schedules.ts"
import { WorkflowScreen } from "../../../../features/execution/screens/WorkflowScreen.tsx"
import { preload } from "../../../../lib/preload.ts"

/**
 * Loads the jobs, the newest runs and the schedules the detail reads. `app` is an installation id, or `system`
 * for Core's own jobs. The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/workflows/$app/$job")({
  staticData: { page: "workflows", detailPage: true },
  loader: ({ context }) => preload(context.registry, jobsAtom, runsAtom(""), schedulesAtom),
  errorComponent: RouteFailure,
  component: WorkflowScreen
})

/**
 * The execution pages' loading state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { InspectorSkeleton, ListSkeleton, SummarySkeleton } from "../../shell/components/PageSkeleton.tsx"
import type { Page } from "../../shell/model/pages.ts"
import { WorkerPoliciesSkeleton } from "./WorkerPoliciesSkeleton.tsx"

const layouts: Partial<Record<Page, ReactNode>> = {
  runs: <ListSkeleton above={<SummarySkeleton compact />} />,
  queues: (
    <ListSkeleton chips>
      <WorkerPoliciesSkeleton />
    </ListSkeleton>
  )
}

/**
 * The list or detail skeleton, whichever the URL opens. Runs show their volume chart, and Queues their filters and
 * worker policies.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionSkeleton() {
  const { runId, scheduleId, jobName } = useParams({ strict: false })
  const { page } = useScreen().view

  if (runId ?? scheduleId ?? jobName) return <InspectorSkeleton fullPage />

  return layouts[page] ?? <ListSkeleton />
}

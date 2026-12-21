/**
 * The execution pages' pending state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { PageSkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The list or detail skeleton, whichever the URL opens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ExecutionSkeleton() {
  const { runId, scheduleId, jobName } = useParams({ strict: false })

  return <PageSkeleton detail={!!(runId ?? scheduleId ?? jobName)} />
}

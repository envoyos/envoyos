/**
 * The pending state of the observability pages. Route `pendingComponent`s are not code-split, so this module stays
 * light.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { PageSkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The page skeleton, or the trace skeleton when the URL opens one trace.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ObservabilitySkeleton() {
  const { traceId } = useParams({ strict: false })

  return <PageSkeleton detail={!!traceId} />
}

/**
 * The Machines page's loading state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"

import { InspectorSkeleton, ListSkeleton, SummarySkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The list or detail skeleton, whichever the URL opens.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function MachinesSkeleton() {
  const { machineId } = useParams({ strict: false })

  if (machineId) return <InspectorSkeleton fullPage />

  return <ListSkeleton above={<SummarySkeleton compact={false} />} />
}

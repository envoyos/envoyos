/**
 * Choose how long each kind of history is kept and review the last retention pass.
 * @stability unstable
 * @since 0.0.1
 */
import { QueryState } from "../../../components/QueryState.tsx"
import { retentionAtom } from "../atoms/retention.ts"
import { RetentionSkeleton } from "../components/DataSkeletons.tsx"
import { RetentionForm } from "../components/RetentionForm.tsx"

/**
 * The retention form for the policy the server last returned.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function RetentionScreen() {
  return (
    <QueryState atom={retentionAtom} name="retention" pending={<RetentionSkeleton />}>
      {(status) => <RetentionForm status={status} />}
    </QueryState>
  )
}

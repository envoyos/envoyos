/**
 * The Inbox and Activity pending state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { PageSkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The list skeleton.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ActivitySkeleton() {
  return <PageSkeleton detail={false} />
}

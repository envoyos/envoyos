/**
 * Pending state for the resources route.
 * @stability unstable
 * @since 0.0.1
 */
import { PageSkeleton } from "../../shell/components/PageSkeleton.tsx"

/**
 * The Resources list skeleton.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InfrastructureSkeleton() {
  return <PageSkeleton detail={false} />
}

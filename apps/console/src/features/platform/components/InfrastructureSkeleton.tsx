/**
 * The Resources page's loading state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"

/**
 * One card per resource reading.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InfrastructureSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading resources"
      className="mx-auto grid max-w-6xl gap-3 p-3 @min-[510px]:grid-cols-2 @min-[720px]:p-[22px] @min-[820px]:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="grid min-h-[142px] min-w-0 content-between rounded-xl border border-hairline bg-panel/40 p-4"
        >
          <SkeletonBox width="55%" height={12} />
          <SkeletonBox width="36%" height={20} />
          <SkeletonBox width="100%" height={40} />
        </div>
      ))}
    </div>
  )
}

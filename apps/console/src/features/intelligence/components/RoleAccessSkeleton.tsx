/**
 * Loading placeholders for role assignments and model access.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"

/**
 * Reserves the space of `count` role assignment rows while they load.
 * @internal
 */
export function AssignmentSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div role="status" className="divide-y divide-hairline rounded-xl border border-hairline @min-[680px]:pt-8">
      <span className="sr-only">Loading roles</span>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="grid items-center gap-4 p-4 @min-[680px]:grid-cols-[minmax(0,1fr)_44%_9rem]">
          <SkeletonBox width="50%" height={13} />
          <SkeletonBox width="100%" height={32} />
          <SkeletonBox className="justify-self-end" width={96} height={24} radius={12} />
        </div>
      ))}
    </div>
  )
}

/**
 * Reserves the layout of the model access screen while it loads.
 * @internal
 */
export function RoleAccessSkeleton() {
  return (
    <section
      aria-label="Loading model access"
      aria-busy="true"
      className="grid w-full grid-cols-1 gap-3 px-3 pt-4 @min-[720px]:px-[22px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SkeletonBox width="min(224px,100%)" height={32} />
        <SkeletonBox width={78} height={12} />
      </div>
      <AssignmentSkeleton />
    </section>
  )
}

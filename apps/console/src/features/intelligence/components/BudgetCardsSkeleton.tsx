/**
 * Loading placeholder for the budget usage cards.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"

/**
 * Reserves the space of `count` budget cards while budget usage loads.
 * @internal
 */
export function BudgetCardsSkeleton({ count = 1 }: { count?: number }) {
  return (
    <div role="status" className="w-full p-3 pt-4 @min-[720px]:px-[22px]">
      <span className="sr-only">Loading budget usage</span>
      <div className="mb-2 flex items-center justify-between">
        <SkeletonBox width="42%" height={32} />
        <SkeletonBox width={100} height={24} radius={12} />
      </div>
      <div className="divide-y divide-hairline rounded-xl border border-hairline pt-8">
        {Array.from({ length: Math.min(count, 5) }, (_, index) => (
          <div
            key={index}
            className="grid items-center gap-4 p-3 @min-[800px]:grid-cols-[2.4fr_1fr_1.15fr_2.5fr_1.15fr_1fr_1.5rem]"
          >
            <div className="grid gap-2">
              <SkeletonBox width="50%" height={14} />
              <SkeletonBox width="35%" height={12} />
            </div>
            <SkeletonBox className="hidden @min-[800px]:block" width={46} height={12} />
            <SkeletonBox className="hidden @min-[800px]:block" width={50} height={12} />
            <SkeletonBox width="100%" height={32} />
            <SkeletonBox width="45%" height={16} />
            <SkeletonBox width={60} height={12} />
            <SkeletonBox className="hidden @min-[800px]:block" width={22} height={12} />
          </div>
        ))}
      </div>
    </div>
  )
}

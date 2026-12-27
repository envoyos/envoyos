/**
 * The usage page while it loads.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"

const card = "panel-surface rounded-xl bg-panel p-4 shadow-card"

/**
 * Keeps the month, the chart and the two lists in place while the costs load.
 * @internal
 */
export function UsageSkeleton() {
  return (
    <div role="status" className="grid w-full min-w-0 gap-3 px-3 pt-3 @min-[720px]:px-[22px]">
      <span className="sr-only">Loading usage</span>
      <div className="flex items-center justify-between">
        <SkeletonBox width={168} height={28} />
        <SkeletonBox width={78} height={28} radius={14} />
      </div>
      <div className={card + " flex h-[86px] items-center justify-between gap-8"}>
        <div className="grid gap-2">
          <SkeletonBox width={96} height={12} />
          <SkeletonBox width={120} height={26} />
        </div>
        <SkeletonBox width="55%" height={8} radius={4} />
      </div>
      <div className={card}>
        <SkeletonBox width={210} height={24} />
        <SkeletonBox className="mt-4" width="100%" height={200} />
      </div>
      <div className="grid gap-3 @min-[720px]:grid-cols-2">
        {[0, 1].map((list) => (
          <div key={list} className={card + " grid gap-5"}>
            <SkeletonBox width={90} height={13} />
            {["70%", "55%", "62%"].map((width) => <SkeletonBox key={width} width={width} height={12} />)}
          </div>
        ))}
      </div>
    </div>
  )
}

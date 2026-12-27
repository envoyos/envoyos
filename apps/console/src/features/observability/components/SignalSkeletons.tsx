/**
 * Loading placeholders for the signal charts and lists of the observability pages.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"

/**
 * The chart card shown while a signal page loads.
 * @internal
 */
export function SignalCharts() {
  return (
    <div className="mx-3 mt-4 mb-2 grid gap-3 rounded-xl border border-hairline p-4 @min-[720px]:mx-[22px]">
      <SkeletonBox width="50%" height={16} />
      <SkeletonBox width="30%" height={12} />
      <SkeletonBox width="100%" height={76} />
    </div>
  )
}

/**
 * One trace's name, facts and steps shown while it loads.
 * @internal
 */
export function TraceSkeleton() {
  return (
    <div role="status" className="grid gap-4 px-3 pt-4 @min-[720px]:px-[22px]">
      <span className="sr-only">Loading trace</span>
      <SkeletonBox width={220} height={32} />
      <SkeletonBox width="100%" height={66} />
      <SkeletonBox width={288} height={32} />
      <div className="grid gap-4 rounded-xl border border-hairline p-4">
        {[92, 60, 72, 48, 80, 56, 66, 40].map((width) => <SkeletonBox key={width} width={width + "%"} height={16} />)}
      </div>
    </div>
  )
}

/**
 * The summary and metric cards shown while the metrics or errors page loads.
 * @internal
 */
export function MetricCards({ metrics, name }: { metrics: boolean; name: string }) {
  return (
    <div role="status">
      <span className="sr-only">Loading {name}</span>
      <div className="grid gap-5 p-3 @min-[720px]:p-[22px]">
        {metrics && <SkeletonBox height={32} width="75%" />}
        <SkeletonBox height={16} width="35%" />
        <SkeletonBox height={76} width="100%" />
        <SkeletonBox height={16} width="20%" />
        {metrics && (
          <div className="grid gap-3 @min-[780px]:grid-cols-2">
            {[1, 2, 3, 4].map((index) => (
              <div key={index} className="grid gap-6 rounded-xl border border-hairline bg-panel/40 p-4">
                <SkeletonBox width="38%" height={14} />
                <SkeletonBox width="100%" height={150} />
                <SkeletonBox width="66%" height={12} />
              </div>
            ))}
          </div>
        )}
      </div>
      {!metrics && <CollectionSkeleton toolbar={false} />}
    </div>
  )
}

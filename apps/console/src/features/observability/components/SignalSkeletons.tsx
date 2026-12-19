import { SkeletonBox } from "@envoyos/ui/skeleton"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/** @internal */
export function SignalCharts() {
  return (
    <div className="mx-3 mt-4 mb-2 grid gap-3 rounded-xl border border-hairline p-4 @min-[720px]:mx-[22px]">
      <SkeletonBox width="50%" height={16} />
      <SkeletonBox width="30%" height={12} />
      <SkeletonBox width="100%" height={76} />
    </div>
  )
}

/** @internal */
export function MetricCards() {
  const { view, name } = useScreen()
  const metrics = view.page === "metrics"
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

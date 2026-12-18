import { SkeletonBox } from "@envoyos/ui/skeleton"
import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"

/** @internal */
export function SignalCharts() {
  return (
    <div className="mx-3 mt-4 mb-3 grid gap-3 @min-[720px]:mx-[22px] @min-[860px]:grid-cols-2">
      {[0, 1].map((index) => (
        <div key={index} className="@container rounded-lg border border-hairline bg-panel/50">
          <div
            className={"grid h-full grid-rows-[auto_1fr_auto] gap-4 p-4 " +
              (index === 0 ? "min-h-[311px] @min-[390px]:min-h-[255px] @min-[460px]:min-h-[239px]" : "min-h-[274px]")}
          >
            {index === 0 ?
              (
                <div className="grid grid-cols-2 gap-3 @min-[390px]:grid-cols-4">
                  {[44, 32, 36, 52].map((width) => (
                    <div key={width} className="grid gap-2">
                      <SkeletonBox width="65%" height={12} />
                      <SkeletonBox width={width} height={17} />
                    </div>
                  ))}
                </div>
              ) :
              <SkeletonBox width="36%" height={14} />}
            <SkeletonBox width="100%" height="100%" />
            <div className="flex justify-between">
              <SkeletonBox width={60} height={10} />
              <SkeletonBox width={60} height={10} />
            </div>
          </div>
        </div>
      ))}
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
      <div className="grid gap-3 p-3 @min-[720px]:p-[22px]">
        {view.app ? <SkeletonBox height={16} width="60%" /> : metrics ?
          (
            <>
              <div className="grid grid-cols-2 gap-3 @min-[540px]:grid-cols-3 @min-[860px]:grid-cols-5">
                {Array.from({ length: 10 }, (_, index) => (
                  <div
                    key={index}
                    className="grid h-[78px] content-between rounded-lg border border-hairline bg-panel/50 p-3 @min-[720px]:h-[86px] @min-[720px]:p-4"
                  >
                    <SkeletonBox width="65%" height={12} />
                    <SkeletonBox width="42%" height={20} />
                  </div>
                ))}
              </div>
              <div className="flex h-[42px] items-center gap-3 rounded-lg border border-hairline p-3">
                <SkeletonBox width="12%" height={12} />
                <SkeletonBox width="72%" height={6} />
                <SkeletonBox width="16%" height={12} />
              </div>
              <div className="grid grid-cols-2 gap-4 rounded-lg border border-hairline p-4 @min-[780px]:grid-cols-4">
                <div className="col-span-full">
                  <SkeletonBox width="22%" height={12} />
                </div>
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="grid h-[66px] content-around">
                    <SkeletonBox width="65%" height={12} />
                    <SkeletonBox width="100%" height={4} />
                    <SkeletonBox width="48%" height={10} />
                  </div>
                ))}
              </div>
            </>
          ) :
          (
            <div className="grid h-[111px] content-between rounded-lg border border-hairline bg-panel/50 p-4">
              <SkeletonBox width={138} height={12} />
              <SkeletonBox width={52} height={20} />
              <SkeletonBox width={72} height={12} />
            </div>
          )}
        <div className={"flex h-[18px] items-center justify-between" + (metrics ? " mt-2" : "")}>
          <SkeletonBox width={115} height={13} />
          <SkeletonBox width="24%" height={12} />
        </div>
        <div className="grid gap-3 @min-[780px]:grid-cols-2">
          {Array.from({ length: metrics ? 6 : 2 }, (_, index) => (
            <div
              key={index}
              className={"grid grid-rows-[auto_1fr_auto] gap-6 rounded-lg border border-hairline bg-panel/50 p-4 " +
                (metrics && index < 2 ? "h-[304px] @min-[780px]:h-[276px]" : "h-[304px]")}
            >
              <SkeletonBox width="38%" height={14} />
              <SkeletonBox width="100%" height="100%" />
              <SkeletonBox width="66%" height={12} />
            </div>
          ))}
        </div>
      </div>
      {!metrics && <CollectionSkeleton toolbar={false} />}
    </div>
  )
}

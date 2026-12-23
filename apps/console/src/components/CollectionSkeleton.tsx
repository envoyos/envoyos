/**
 * The placeholder of a list while it loads, in the layout the owner saved.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"

import { useCollectionDisplay } from "../hooks/useCollectionDisplay.ts"
import { useScreen } from "../hooks/useScreen.ts"

const widths = ["55%", "72%", "46%", "62%", "58%", "38%"]

function PendingTable({ grouped, count }: { grouped: boolean; count: number }) {
  const rows = widths.slice(0, count)
  return (
    <div className="px-3 pb-8 @min-[720px]:px-[22px]">
      {grouped && (
        <div className="flex h-12 items-center ps-1.5">
          <SkeletonBox height={12} width={94} />
        </div>
      )}
      <div className="overflow-hidden rounded-lg border border-hairline divide-y divide-hairline">
        <div className="hidden h-8 grid-cols-[2fr_1fr_1fr_1fr] items-center bg-panel @min-[560px]:grid">
          {[74, 42, 62, 50].map((width) => (
            <div key={width} className="px-3">
              <SkeletonBox height={11} width={width} />
            </div>
          ))}
        </div>
        {rows.map((width) => (
          <div
            className="grid h-[114px] items-center gap-3 px-3 py-3 @min-[560px]:h-[38.33px] @min-[560px]:grid-cols-[2fr_1fr_1fr_1fr] @min-[560px]:gap-0 @min-[560px]:p-0"
            key={width}
          >
            <div className="min-w-0 @min-[560px]:px-3">
              <SkeletonBox width={width} height={12} />
            </div>
            {["41%", "55%", "72%"].map((size) => (
              <div key={size} className="flex items-center @min-[560px]:px-3">
                <div className="w-2/5 @min-[560px]:hidden">
                  <SkeletonBox width="48%" height={10} />
                </div>
                <div className="flex-1">
                  <SkeletonBox width={size} height={11} />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function PendingBoard({ lanes }: { lanes: ReadonlyArray<number> }) {
  return (
    <div className="flex items-stretch gap-2 overflow-hidden px-2 pb-6">
      {lanes.map((count, index) => (
        <div
          key={index}
          className="w-[354px] max-w-[90%] shrink-0 rounded-lg bg-black/[.025] dark:bg-black/15 px-[13px] pb-3"
        >
          <div className="flex h-12 items-center px-1.5">
            <SkeletonBox width={92} height={12} />
          </div>
          <div className="grid gap-2">
            {widths.slice(0, count).map((width) => (
              <div key={width} className="grid h-[66px] items-center bg-panel px-3 py-1 rounded-md">
                <SkeletonBox width={width} height={12} />
                <SkeletonBox width="44%" height={10} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function PendingTimeline() {
  return (
    <div className="relative [--rail:clamp(180px,29cqw,310px)]">
      <div className="flex h-12 items-center gap-6 overflow-hidden px-3">
        {Array.from({ length: 14 }, (_, index) => (
          <div key={index} className="grid shrink-0 gap-2">
            <SkeletonBox width={86} height={10} />
            <SkeletonBox width={38} height={9} />
          </div>
        ))}
      </div>
      {widths.map((width) => (
        <div
          key={width}
          className="flex h-11 w-(--rail) items-center gap-2 border-e border-hairline px-3 @min-[720px]:px-[22px]"
        >
          <SkeletonBox width={15} height={15} radius={4} />
          <SkeletonBox width={width} height={12} />
        </div>
      ))}
    </div>
  )
}

/**
 * Follow the saved display even before the rows needed to validate its columns arrive.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function CollectionSkeleton(
  { toolbar = true, rows = widths.length, lanes = [3, 2, 1], layout: initial = "table" }: {
    toolbar?: boolean
    /** Table rows, at most six. */
    rows?: number
    /** Cards in each board column. */
    lanes?: ReadonlyArray<number>
    /** The page's default layout, before the operator saves one. */
    layout?: "table" | "timeline"
  }
) {
  const { name } = useScreen()
  const { savedDisplay } = useCollectionDisplay()
  const layout = savedDisplay?.layout ?? initial

  return (
    <div role="status" className="min-w-0">
      <span className="sr-only">Loading {name}</span>
      {toolbar && (
        <div className="flex gap-2 items-center px-3 py-2 @min-[720px]:px-[22px]">
          <div className="mr-auto min-w-0 flex-1 max-w-72 h-8 pointer-coarse:h-11">
            <SkeletonBox height="100%" width="100%" radius={8} />
          </div>
          <SkeletonBox width={28} height={28} radius="50%" />
          <SkeletonBox width={28} height={28} radius="50%" />
        </div>
      )}
      {layout === "timeline"
        ? <PendingTimeline />
        : layout === "board"
        ? <PendingBoard lanes={lanes} />
        : <PendingTable grouped={!!savedDisplay?.group} count={rows} />}
    </div>
  )
}

/**
 * The pieces each feature's loading state is built from.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"
import type { ComponentProps, ReactNode } from "react"

import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"

/**
 * A record's loading state, as a full page or as the side panel.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function InspectorSkeleton({ fullPage = false }: { fullPage?: boolean }) {
  return (
    <aside role="status" className={fullPage ? "px-[max(1rem,calc((100%-840px)/2))] pt-3 pb-20" : "console-inspector"}>
      <span className="sr-only">Loading details</span>
      <div className="flex h-11 items-center justify-between">
        <SkeletonBox width={90} height={12} />
        <SkeletonBox width={24} height={24} radius="50%" />
      </div>
      <div className="mt-3 mb-4 flex h-7 items-center">
        <SkeletonBox width="55%" height={18} />
      </div>
      {["46%", "39%", "54%", "32%", "42%"].map((width) => (
        <div key={width} className="flex h-10 items-center justify-between border-b border-hairline">
          <SkeletonBox width="20%" height={12} />
          <SkeletonBox width={width} height={12} />
        </div>
      ))}
    </aside>
  )
}

/**
 * The summary card above a list, such as the run volume chart.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SummarySkeleton({ compact }: { compact: boolean }) {
  return (
    <div
      className={"mx-3 mt-4 mb-2 grid content-between rounded-xl bg-panel p-4 @min-[720px]:mx-[22px] " +
        (compact ? "h-[104px]" : "h-[108px]")}
    >
      <SkeletonBox width={136} height={14} />
      <SkeletonBox width="100%" height={10} />
      <div className="flex gap-6">
        <SkeletonBox width="18%" height={12} />
        <SkeletonBox width="21%" height={12} />
      </div>
    </div>
  )
}

/**
 * A list's loading state: optional parts above the rows, the rows, then `children`.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ListSkeleton({ heading = false, chips = false, above, children, ...rows }: {
  /** The heading row with an action, as on Accounts or Agents. */
  heading?: boolean
  /** The filter chips row, as on Queues. */
  chips?: boolean
  /** A chart or summary between the chips and the rows. */
  above?: ReactNode
  children?: ReactNode
} & Pick<ComponentProps<typeof CollectionSkeleton>, "rows" | "lanes" | "layout">) {
  return (
    <>
      {heading && (
        <div className="mx-3 mt-4 grid gap-2 @min-[720px]:mx-[22px]">
          <div className="flex h-6 items-center justify-between">
            <SkeletonBox width="34%" height={13} />
            <SkeletonBox width={105} height={24} radius={12} />
          </div>
        </div>
      )}
      {chips && (
        <div className="flex gap-2 px-3 pt-4 pb-1 @min-[720px]:px-[22px]">
          <SkeletonBox width={98} height={24} radius={12} />
          <SkeletonBox width={90} height={24} radius={12} />
        </div>
      )}
      {above}
      <CollectionSkeleton {...rows} />
      {children}
    </>
  )
}

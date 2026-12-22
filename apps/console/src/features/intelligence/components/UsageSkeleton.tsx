/**
 * Loading placeholder for the AI usage screen.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"

/**
 * Reserves the layout of the daily usage chart and breakdown while costs load.
 * @internal
 */
export function UsageSkeleton() {
  return (
    <div role="status" className="grid w-full min-w-0 gap-5 p-3 @min-[720px]:p-[22px]">
      <span className="sr-only">Loading usage</span>
      <section className="grid min-w-0 gap-4">
        <header className="flex items-center gap-2">
          <h2 className="mr-auto text-[15px] font-semibold">Daily usage</h2>
          <SkeletonBox width={72} height={24} radius={12} />
          <SkeletonBox width={100} height={24} />
        </header>
        <div className="overflow-hidden rounded-xl border border-hairline">
          <div className="grid grid-cols-3 divide-x divide-hairline border-b border-hairline">
            {["Spend", "Requests", "Tokens"].map((label) => (
              <div
                key={label}
                className="grid h-[68px] content-center gap-2 px-2.5 @min-[520px]:h-[74px] @min-[520px]:px-4"
              >
                <span className="text-xs text-fg-muted">{label}</span>
                <SkeletonBox width="55%" height={18} />
              </div>
            ))}
          </div>
          <div className="p-3 @min-[520px]:p-4">
            <SkeletonBox width="100%" height={194} />
          </div>
          <div className="flex h-10 items-center border-t border-hairline px-4">
            <SkeletonBox width={58} height={12} />
          </div>
        </div>
      </section>
      <div className="grid min-w-0 gap-2">
        <div className="flex gap-2">
          <SkeletonBox width={80} height={24} radius={12} />
          <SkeletonBox width={100} height={24} radius={12} />
          <SkeletonBox className="ml-auto" width={100} height={24} />
        </div>
        <div className="divide-y divide-hairline rounded-xl border border-hairline pt-8">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex h-[43px] items-center justify-between px-4">
              <SkeletonBox width="24%" height={14} />
              <SkeletonBox width="42%" height={12} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

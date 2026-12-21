/**
 * Pending states of the settings pages. Route `pendingComponent`s are not code-split, so this module draws boxes and
 * imports no screen.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"
import type { ReactNode } from "react"

function Rows({ count, height }: { count: number; height: number }) {
  return (
    <div className="grid divide-y divide-hairline rounded-xl border border-hairline">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex items-center gap-3 p-4">
          <SkeletonBox width={36} height={36} radius={10} />
          <div className="mr-auto grid gap-2">
            <SkeletonBox width={120} height={13} />
            <SkeletonBox width={88} height={11} />
          </div>
          <SkeletonBox width="30%" height={height} />
        </div>
      ))}
    </div>
  )
}

function Page({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div
      role="status"
      aria-label={"Loading " + label}
      className={(wide ? "max-w-5xl" : "max-w-[1040px]") + " mx-auto grid gap-5 px-4 pt-6 pb-20 @min-[720px]:px-8"}
    >
      {children}
    </div>
  )
}

/**
 * The workspace settings page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function SettingsSkeleton() {
  return (
    <Page label="settings">
      <div className="grid items-start gap-6 @min-[860px]:grid-cols-[minmax(0,1fr)_17rem]">
        <Rows count={4} height={28} />
        <SkeletonBox width="100%" height={260} radius={12} />
      </div>
    </Page>
  )
}

/**
 * The delivery rules list.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DeliveryRulesSkeleton() {
  return (
    <Page label="delivery rules">
      <div className="flex items-center justify-between">
        <SkeletonBox width={140} height={16} />
        <SkeletonBox width={180} height={28} />
      </div>
      <SkeletonBox width="100%" height={132} radius={8} />
      <SkeletonBox width="100%" height={132} radius={8} />
    </Page>
  )
}

/**
 * The shared services page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function ServicesSkeleton() {
  return (
    <Page label="services" wide>
      <div className="flex items-center justify-between">
        <SkeletonBox width={140} height={16} />
        <SkeletonBox width={110} height={28} />
      </div>
      <div className="grid gap-3 @min-[810px]:grid-cols-2">
        {Array.from({ length: 6 }, (_, index) => <SkeletonBox key={index} width="100%" height={92} radius={12} />)}
      </div>
    </Page>
  )
}

/**
 * The delivery channels page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function NotificationsSkeleton() {
  return (
    <Page label="notifications">
      <SkeletonBox width={140} height={16} />
      <Rows count={2} height={22} />
      <SkeletonBox width="100%" height={120} radius={12} />
    </Page>
  )
}

/**
 * The updates page.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function UpdatesSkeleton() {
  return (
    <Page label="updates">
      <div className="flex items-center justify-between">
        <SkeletonBox width={140} height={16} />
        <SkeletonBox width={150} height={28} />
      </div>
      <SkeletonBox width="100%" height={180} radius={12} />
      <Rows count={2} height={22} />
    </Page>
  )
}

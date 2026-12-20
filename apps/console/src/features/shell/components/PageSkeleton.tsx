/**
 * Reserve space for the active page while its records load.
 * @stability unstable
 * @since 0.0.1
 */
import { SkeletonBox } from "@envoyos/ui/skeleton"
import type { ComponentType } from "react"

import { CollectionSkeleton } from "../../../components/CollectionSkeleton.tsx"
import { useScreen } from "../../../hooks/useScreen.ts"
import {
  BackupsSkeleton,
  CacheSkeleton,
  DatabaseSkeleton,
  RetentionSkeleton,
  SearchSkeleton,
  StorageSkeleton,
  UploadsSkeleton
} from "../../data/components/DataSkeletons.tsx"
import { AutomationsSkeleton } from "../../execution/components/AutomationsSkeleton.tsx"
import { WorkerPoliciesSkeleton } from "../../execution/components/WorkerPoliciesSkeleton.tsx"
import { BudgetCardsSkeleton } from "../../intelligence/components/BudgetCardsSkeleton.tsx"
import { RoleAccessSkeleton } from "../../intelligence/components/RoleAccessSkeleton.tsx"
import { UsageSkeleton } from "../../intelligence/components/UsageSkeleton.tsx"
import { MetricCards, SignalCharts } from "../../observability/components/SignalSkeletons.tsx"
import {
  NotificationsSkeleton,
  ServicesSkeleton,
  SettingsSkeleton,
  UpdatesSkeleton
} from "../../settings/components/SettingsSkeleton.tsx"
import type { Page } from "../model/pages.ts"

const pages: Partial<Record<Page, ComponentType>> = {
  guests: AccessSkeleton,
  shares: AccessSkeleton,
  devices: AccessSkeleton,
  sessions: AccessSkeleton,
  credentials: AccessSkeleton,
  cache: CacheSkeleton,
  search: SearchSkeleton,
  uploads: UploadsSkeleton,
  notifications: NotificationsSkeleton,
  updates: UpdatesSkeleton,
  database: DatabaseSkeleton,
  storage: StorageSkeleton,
  backups: BackupsSkeleton,
  retention: RetentionSkeleton,
  settings: SettingsSkeleton,
  services: ServicesSkeleton,
  automations: AutomationsSkeleton,
  "ai-access": RoleAccessSkeleton,
  budgets: BudgetCardsSkeleton,
  usage: UsageSkeleton
}

/** @internal */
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

function Summary({ compact }: { compact: boolean }) {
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

function ResourceCards() {
  return (
    <div
      role="status"
      aria-label="Loading resources"
      className="mx-auto grid max-w-6xl gap-3 p-3 @min-[510px]:grid-cols-2 @min-[720px]:p-[22px] @min-[820px]:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="grid min-h-[142px] min-w-0 content-between rounded-xl border border-hairline bg-panel/40 p-4"
        >
          <SkeletonBox width="55%" height={12} />
          <SkeletonBox width="36%" height={20} />
          <SkeletonBox width="100%" height={40} />
        </div>
      ))}
    </div>
  )
}

function AccessSkeleton() {
  const { view } = useScreen()
  const single = view.page === "sessions" || view.page === "credentials"

  return (
    <div
      role="status"
      aria-label="Loading access"
      className="mx-auto grid max-w-[1040px] gap-4 px-3 pt-5 @min-[720px]:px-[22px]"
    >
      <div className="flex items-center justify-between">
        <SkeletonBox width="35%" height={32} />
        <SkeletonBox width={88} height={24} />
      </div>
      <SkeletonBox width={single ? 100 : 194} height={20} />
      <div className="grid divide-y divide-hairline rounded-xl border border-hairline">
        {(single ? [1] : [1, 2, 3]).map((index) => (
          <div className="flex items-center gap-3 p-4" key={index}>
            <SkeletonBox width={38} height={38} radius={10} />
            <div className="mr-auto grid gap-2">
              <SkeletonBox width={96} height={13} />
              <SkeletonBox width={72} height={11} />
            </div>
            <SkeletonBox width="40%" height={single ? 74 : 24} />
          </div>
        ))}
      </div>
    </div>
  )
}

function OpenAlerts() {
  return (
    <div role="status" aria-label="Loading alerts" className="grid gap-3 px-3 pt-4 @min-[720px]:px-[22px]">
      <div className="flex h-5 items-center justify-between">
        <SkeletonBox width={110} height={14} />
        <SkeletonBox width={82} height={12} />
      </div>
      <div className="divide-y divide-hairline border-t border-hairline">
        {["35%", "49%", "38%", "28%"].map((width) => (
          <div key={width} className="flex h-12 items-center justify-between">
            <SkeletonBox width={width} height={13} />
            <SkeletonBox width={72} height={14} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** @internal */
export function PageSkeleton({ detail }: { detail: boolean }) {
  const { view } = useScreen()
  const { page } = view
  if (detail && page !== "traces") return <InspectorSkeleton fullPage />
  const Layout = pages[page]
  if (Layout) return <Layout />

  if (page === "metrics" || page === "errors") return <MetricCards />
  if (page === "infrastructure") return <ResourceCards />
  if (view.inbox === "alerts") return <OpenAlerts />

  return (
    <>
      {["accounts", "bindings", "webhooks", "agents", "mcp", "providers"].includes(
        page
      ) && (
        <div className="mx-3 mt-4 grid gap-2 @min-[720px]:mx-[22px]">
          <div className="flex h-6 items-center justify-between">
            <SkeletonBox width="34%" height={13} />
            <SkeletonBox width={105} height={24} radius={12} />
          </div>
        </div>
      )}
      {page === "queues" && (
        <div className="flex gap-2 px-3 pt-4 pb-1 @min-[720px]:px-[22px]">
          <SkeletonBox width={98} height={24} radius={12} />
          <SkeletonBox width={90} height={24} radius={12} />
        </div>
      )}
      {(page === "logs" || page === "traces" && !detail) && <SignalCharts />}
      {["machines", "incidents", "runs"].includes(page) && <Summary compact={page === "runs"} />}
      <CollectionSkeleton />
      {page === "queues" && <WorkerPoliciesSkeleton />}
    </>
  )
}

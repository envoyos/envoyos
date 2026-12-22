/**
 * The data pages' loading state. Route `pendingComponent`s are not code-split, so this module stays light.
 * @stability unstable
 * @since 0.0.1
 */
import { useParams } from "@tanstack/react-router"
import { type ComponentType, lazy, Suspense } from "react"

import { useScreen } from "../../../hooks/useScreen.ts"
import { InspectorSkeleton, ListSkeleton, SummarySkeleton } from "../../shell/components/PageSkeleton.tsx"
import type { Page } from "../../shell/model/pages.ts"
import type * as DataSkeletons from "./DataSkeletons.tsx"

// These skeletons render their real screen around sample rows, so they load on demand with that page instead of
// with the shell.
const dataSkeleton = (name: keyof typeof DataSkeletons) =>
  lazy(() => import("./DataSkeletons.tsx").then((module) => ({ default: module[name] })))

const skeletons: Partial<Record<Page, ComponentType>> = {
  cache: dataSkeleton("CacheSkeleton"),
  search: dataSkeleton("SearchSkeleton"),
  uploads: dataSkeleton("UploadsSkeleton"),
  database: dataSkeleton("DatabaseSkeleton"),
  storage: dataSkeleton("StorageSkeleton"),
  backups: dataSkeleton("BackupsSkeleton"),
  retention: dataSkeleton("RetentionSkeleton")
}

/**
 * The page's own skeleton, loaded with the page, or the record skeleton when the URL opens one application.
 * @stability unstable
 * @category components
 * @since 0.0.1
 */
export function DataPending() {
  const { appId } = useParams({ strict: false })
  const Skeleton = skeletons[useScreen().view.page]

  if (appId) return <InspectorSkeleton fullPage />
  if (!Skeleton) return <ListSkeleton />

  return (
    <Suspense fallback={<ListSkeleton above={<SummarySkeleton compact={false} />} />}>
      <Skeleton />
    </Suspense>
  )
}

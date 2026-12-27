/**
 * Loading layouts for the data pages.
 * @stability unstable
 * @since 0.0.1
 */
import type { CacheStatistics, SearchModel, SearchStatus } from "@envoyos/api/Workspace"
import { defaultRetention } from "@envoyos/protocol/Retention"
import type { PanelSummary } from "@envoyos/protocol/Telemetry"
import { Skeleton } from "@envoyos/ui/skeleton"
import type { ReactNode } from "react"

import { PageColumn } from "../../../components/PageHeader.tsx"
import { searchModels } from "../atoms/searchModels.ts"
import { storageUses } from "../model/storageUse.ts"
import type { Upload } from "../model/uploadActivity.ts"
import { ApplicationDatabases } from "./ApplicationDatabases.tsx"
import type { BackupHost } from "./ArchiveActions.tsx"
import { BackupsLayout } from "./BackupsLayout.tsx"
import { CacheReadings } from "./CacheReadings.tsx"
import { DatabaseReadings } from "./DatabaseReadings.tsx"
import { RetentionForm } from "./RetentionForm.tsx"
import { SearchDocuments } from "./SearchDocuments.tsx"
import { SearchModelsLayout } from "./SearchModels.tsx"
import { StorageApps } from "./StorageApps.tsx"
import { StorageOverview } from "./StorageOverview.tsx"
import { UploadActivityList } from "./UploadActivityList.tsx"

// Each skeleton renders its page's real layout around sample values, inert, so the page keeps its size when the data
// arrives.
const database: typeof PanelSummary.Type = {
  panel: "database",
  scope: "installation",
  from: 0,
  to: 0,
  freshness: "current",
  collectedAt: null,
  values: {
    database_connections: 8,
    database_connection_limit: 20,
    database_waiting_locks: 0,
    database_size_bytes: 12000000,
    database_migrations_applied: 3,
    database_runtime_owned_tables: 0
  }
}

const allocations = Array.from({ length: 4 }, (_, index) => ({
  id: String(index),
  app: "Application " + (index + 1),
  objects: 120,
  bytes: (index + 1) * 1000000000,
  limit: 8000000000,
  reserved: 400000000,
  retained: 12000000,
  principals: []
}))

const checkpoints = Object.fromEntries(
  Object.entries({
    inventory_ms: 1700000000000,
    repository_bytes: 3200000000,
    remote: 1,
    snapshot_ms: 1700000000000,
    snapshot_status: 1,
    check_ms: 1700000000000,
    check_status: 1,
    restore_ms: 1700000000000,
    restore_status: 1,
    kit_ms: 1700000000000,
    kit_status: 1,
    objects_ms: 1700000000000,
    objects_status: 1,
    listed: 1,
    next_backup_ms: 1700000000000
  }).map(([name, value]) => ["external_core_" + name, value])
)

const host: BackupHost = {
  kit: { required: false, savedAt: 1700000000000 },
  history: [],
  offline: false,
  checkedAt: 1700000000000
}

const retention = {
  policy: defaultRetention,
  revision: 0,
  defaults: defaultRetention,
  fixed: [{ target: "core.idempotency", days: 7 }, { target: "identity.expired", days: 1 }],
  runs: []
}

const cache: typeof CacheStatistics.Type = {
  hits: 2000,
  misses: 20,
  evictions: 0,
  waits: 0,
  loads: 0,
  errors: 0,
  remoteErrors: 0,
  profile: "local",
  remoteHits: 10,
  size: 250,
  capacity: 1000,
  settingsTtlMs: 50000,
  searchTtlMs: 15000
}

const search: typeof SearchStatus.Type = {
  generation: 1,
  documents: 1000,
  indexAgeMs: 10000,
  failed: 0,
  rebuilds: [{ phase: "running", processed: 740, failed: 0, updatedAt: 1700000000000 }]
}

const uploads: ReadonlyArray<Upload> = [
  {
    section: "Transfer",
    id: "transfer",
    name: "Archive.zip",
    app: "Application",
    scope: "application",
    bytes: 1000000,
    state: "pending",
    created: 1700000000000,
    expires: 1700000000000
  },
  ...["thumbnail", "scan", "ocr", "pdf"].map((kind): Upload => ({
    section: "Processing",
    id: kind,
    name: kind,
    kind,
    app: "Application",
    scope: "application",
    implementation: "Processor",
    version: 1,
    bytes: 2000000,
    attempts: 1,
    consent: false,
    updated: 1700000000000,
    state: "completed"
  }))
]

const models: ReadonlyArray<typeof SearchModel.Type> = [{
  key: "provider/model/768",
  state: "active",
  profile: "profile",
  provider: "ollama",
  model: "Embedding model",
  dimension: 768,
  privacy: "confidential",
  created: 1700000000000,
  activated: 1700000000000,
  documents: 1000,
  covered: 1000,
  pending: 0,
  failed: 0,
  failures: []
}]

function Sample({ name, children }: { name: string; children: ReactNode }) {
  return <Skeleton loading label={"Loading " + name}>{children}</Skeleton>
}

/**
 * The database server's readings while they load.
 * @internal
 */
export function DatabaseReadingsSkeleton() {
  return (
    <Sample name="database">
      <DatabaseReadings summary={database} />
    </Sample>
  )
}

/**
 * The database page while it loads. The app databases load on their own.
 * @internal
 */
export function DatabaseSkeleton() {
  return (
    <PageColumn kind="list" className="grid max-w-[860px] gap-6 pb-16">
      <ApplicationDatabases />
      <DatabaseReadingsSkeleton />
    </PageColumn>
  )
}

/**
 * The storage page while it loads.
 * @internal
 */
export function StorageSkeleton() {
  return (
    <Sample name="storage">
      <PageColumn kind="list" className="grid gap-6 pb-16">
        <StorageOverview uses={storageUses(allocations)} />
        <StorageApps uses={storageUses(allocations)} />
      </PageColumn>
    </Sample>
  )
}

/**
 * The backups page while it loads.
 * @internal
 */
export function BackupsSkeleton() {
  return (
    <Sample name="backups">
      <PageColumn kind="list" className="grid max-w-[860px] gap-6 pb-16">
        <BackupsLayout host={host} summary={checkpoints} stale={false} />
      </PageColumn>
    </Sample>
  )
}

/**
 * The cache page while it loads.
 * @internal
 */
export function CacheSkeleton() {
  return (
    <Sample name="cache">
      <CacheReadings stats={cache} />
    </Sample>
  )
}

/**
 * The search documents while it loads.
 * @internal
 */
export function SearchDocumentsSkeleton() {
  return (
    <Sample name="search">
      <SearchDocuments status={search} />
    </Sample>
  )
}

/**
 * Smart search while it loads. The sample is inert, so its actions cannot be used.
 * @internal
 */
export function SearchModelsSkeleton() {
  return (
    <Sample name="smart search">
      <SearchModelsLayout models={models} source={searchModels} />
    </Sample>
  )
}

/**
 * The search page while it loads.
 * @internal
 */
export function SearchSkeleton() {
  return (
    <PageColumn kind="list" className="grid max-w-[860px] gap-6 pb-16">
      <SearchDocumentsSkeleton />
      <SearchModelsSkeleton />
    </PageColumn>
  )
}

/**
 * The uploads page while it loads.
 * @internal
 */
export function UploadsSkeleton() {
  return (
    <Sample name="uploads">
      <UploadActivityList rows={uploads} />
    </Sample>
  )
}

/**
 * The retention page while it loads.
 * @internal
 */
export function RetentionSkeleton() {
  return (
    <Sample name="retention">
      <RetentionForm status={retention} sample />
    </Sample>
  )
}

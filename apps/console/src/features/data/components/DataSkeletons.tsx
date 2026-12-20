import { defaultRetention } from "@envoyos/protocol/Retention"

import { ScreenSkeleton } from "../../../components/ScreenSkeleton.tsx"
import { BackupsScreen } from "../screens/BackupsScreen.tsx"
import { CacheScreen } from "../screens/CacheScreen.tsx"
import { DatabaseScreen } from "../screens/DatabaseScreen.tsx"
import { RetentionScreen } from "../screens/RetentionScreen.tsx"
import { SearchScreen } from "../screens/SearchScreen.tsx"
import { StorageScreen } from "../screens/StorageScreen.tsx"
import { UploadsScreen } from "../screens/UploadsScreen.tsx"

// Measure the same cards and mount their independent host queries alongside the page request.
const database = [
  { name: "database_connections", value: 8 },
  { name: "database_connection_limit", value: 20 },
  { name: "database_waiting_locks", value: 0 },
  { name: "database_size_bytes", value: 12000000 },
  { name: "database_migrations_applied", value: 3 },
  { name: "database_runtime_owned_tables", value: 0 }
]

const allocations = Array.from({ length: 4 }, (_, index) => ({
  id: String(index),
  app: "Application " + (index + 1),
  objects: 120,
  bytes: (index + 1) * 1000000000,
  limit: 8000000000,
  reserved: 400000000,
  retained: 12000000
}))

const checkpoints = [
  ...Object.entries({
    backup_target_ms: 1700000000000,
    backup_age_seconds: 3600,
    backup_objects: 1700,
    backup_bytes: 3200000000,
    backup_archive_observed_seconds: 20,
    backup_drill_age_seconds: 3600,
    backup_drill_duration_ms: 90000,
    backup_database_loss_ms: 600000,
    backup_object_loss_ms: 600000
  }).map(([name, value]) => ({ name, value, section: "Recovery" })),
  ...Array.from({ length: 14 }, (_, index) => {
    const started = 1700000000000 - index * 86400000
    return {
      id: String(index),
      name: "Daily backup",
      state: "Verified",
      started,
      target: started + 4000,
      verified: started + 72000,
      count: 1700,
      bytes: 3200000000
    }
  })
]

const retention = [{
  policy: defaultRetention,
  revision: 0,
  defaults: defaultRetention,
  fixed: [{ target: "core.idempotency", days: 7 }, { target: "identity.expired", days: 1 }],
  runs: []
}]

const cache = Object.entries({
  hits: 2000,
  misses: 20,
  evictions: 0,
  waits: 0,
  loads: 0,
  errors: 0,
  remoteErrors: 0,
  profile: "Local cache",
  remoteHits: 10,
  size: 250,
  capacity: 1000,
  settingsTtlMs: 50000,
  searchTtlMs: 15000
}).map(([name, value]) => ({ name, value }))

const search = [
  { name: "activeModel", value: "Index model" },
  { name: "documents", value: 1000 },
  { name: "covered", value: 950 },
  { name: "generation", value: 1 },
  { name: "dimension", value: 384 },
  { name: "failed", value: 0 },
  { name: "indexAgeMs", value: 10000 },
  {
    name: "rebuilds",
    value: [{ model: "Index model", phase: "running", processed: 740, failed: 0, updatedAt: 1700000000000 }]
  }
]

const uploads = [
  { name: "Archive.zip", app: "Application", bytes: 1000000, state: "pending", expires: 1700000000000 },
  ...["thumbnail", "scan", "ocr", "pdf"].map((kind) => ({
    name: kind,
    kind,
    section: "Processing",
    app: "Application",
    implementation: "Processor",
    version: 1,
    bytes: 2000000,
    attempts: 1,
    created: 1700000000000,
    state: "completed"
  }))
]

/** @internal */
export function DatabaseSkeleton() {
  return (
    <ScreenSkeleton rows={database}>
      <DatabaseScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function StorageSkeleton() {
  return (
    <ScreenSkeleton rows={allocations}>
      <StorageScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function BackupsSkeleton() {
  return (
    <ScreenSkeleton rows={checkpoints}>
      <BackupsScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function CacheSkeleton() {
  return (
    <ScreenSkeleton rows={cache}>
      <CacheScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function SearchSkeleton() {
  return (
    <ScreenSkeleton rows={search}>
      <SearchScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function UploadsSkeleton() {
  return (
    <ScreenSkeleton rows={uploads}>
      <UploadsScreen />
    </ScreenSkeleton>
  )
}

/** @internal */
export function RetentionSkeleton() {
  return (
    <ScreenSkeleton rows={retention}>
      <RetentionScreen />
    </ScreenSkeleton>
  )
}

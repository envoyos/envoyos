/**
 * The data slice: storage use per app, uploads and processing jobs, where files live, backup reports and suspended
 * credentials, the retention policy and its last pass, the search index and its embedding models, and cache counters.
 * Storage rows name the cast's apps; backups report only when `cast.data.backups` is set.
 * @stability unstable
 * @since 0.0.1
 */
import type { StorageAllocation, UploadActivity } from "@envoyos/api/Dashboard"
import type { CacheStatistics, RetentionStatus, SearchModel, SearchStatus } from "@envoyos/api/Workspace"
import { defaultRetention } from "@envoyos/protocol/Retention"

import type { Cast } from "../cast.ts"
import { previewId } from "../ids.ts"
import type { Served } from "../served.ts"

/**
 * One suspended service after a restore.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Suspended = Served<"recovery", "suspended">[number]

/**
 * The data slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface DataSlice {
  readonly allocations: ReadonlyArray<typeof StorageAllocation.Type>
  /** Newest first by creation (transfers) or last attempt (processing). */
  readonly uploads: ReadonlyArray<typeof UploadActivity.Type>
  readonly placement: Served<"dashboard", "storagePlacement">
  /** The recovery summary the overview and Backups read. */
  readonly recovery: Served<"recovery", "status">
  readonly suspended: ReadonlyArray<Suspended>
  readonly retention: typeof RetentionStatus.Type
  readonly search: typeof SearchStatus.Type
  readonly models: ReadonlyArray<typeof SearchModel.Type>
  readonly cache: typeof CacheStatistics.Type
}

type RetentionRun = (typeof RetentionStatus.Type)["runs"][number]

const minute = 60_000
const hour = 3_600_000
const day = 86_400_000
const gigabyte = 1_073_741_824

/**
 * The default quota of an app, in bytes.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const defaultQuota = 8 * gigabyte

/**
 * The backup report of a repository that passed every check, at `at`. Keys follow the external reporter's
 * `external_<repository>_<field>` names.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const backupReport = (at: number): Record<string, number> => {
  const fields: Record<string, number> = {
    inventory_ms: at + 90_000,
    repository_bytes: 3_198_485_555,
    remote: 1,
    database_envoyos_bytes: 412_318_720,
    database_envoyos_connections: 14,
    kit_status: 1,
    kit_ms: at,
    kit_last_ms: at,
    objects_status: 1,
    objects_ms: at,
    objects_last_ms: at,
    objects: 1435,
    expected: 1435,
    object_bytes: 2_786_166_835,
    listed: 1,
    point_bytes: 412_318_720,
    gap_seconds: 10_800,
    oldest_ms: at - 30 * day,
    snapshot_ms: at,
    snapshot_last_ms: at,
    snapshot_seconds: 72,
    snapshot_reason: 0,
    snapshot_status: 1,
    check_ms: at + minute,
    check_last_ms: at + minute,
    check_seconds: 41,
    check_reason: 0,
    check_status: 1,
    restore_ms: at - 2 * hour,
    restore_last_ms: at - 2 * hour,
    restore_seconds: 93,
    restore_reason: 0,
    restore_status: 1,
    restore_latest: 1,
    next_backup_ms: at + day
  }

  return Object.fromEntries(Object.entries(fields).map(([key, value]) => ["external_core_" + key, value]))
}

const processingKinds = [
  ["thumbnail", "sharp"],
  ["scan", "clamav"],
  ["ocr", "tesseract"],
  ["pdf", "local"]
] as const

const uploadsOf = (cast: Cast, now: number): ReadonlyArray<typeof UploadActivity.Type> => {
  const apps = cast.platform.apps
  if (apps.length === 0) return []

  return Array.from({ length: cast.data.uploads }, (_, index): typeof UploadActivity.Type => {
    const app = apps[(index + 1) % apps.length]
    const at = now - (index * 6 + 4) * minute

    if (index % 3 === 0) {
      return {
        section: "Transfer",
        id: previewId("upload", index),
        app: app.slug,
        scope: app.id,
        bytes: 412_000_000 - index * 1_000_000,
        state: "pending",
        name: index === 0 ? "Archive.zip" : "Upload " + (index + 1) + ".zip",
        created: at,
        expires: at + hour
      }
    }

    const [kind, implementation] = processingKinds[index % processingKinds.length]

    return {
      section: "Processing",
      id: previewId("upload", index),
      app: app.slug,
      scope: app.id,
      bytes: 385_000 + index * 120_000,
      state: index % 7 === 2 ? "retry" : "completed",
      kind,
      name: kind,
      implementation,
      attempts: index % 7 === 2 ? 2 : 1,
      version: kind === "thumbnail" ? 3 : 1,
      consent: false,
      updated: at
    }
  })
}

const searchModel = (now: number, documents: number): typeof SearchModel.Type => ({
  key: "ollama/all-minilm/384",
  state: "active",
  profile: "search-small",
  provider: "ollama",
  model: "all-minilm",
  dimension: 384,
  privacy: "confidential",
  created: now - 9 * day,
  activated: now - 8 * day,
  documents,
  covered: documents,
  pending: 0,
  failed: 0,
  failures: []
})

/**
 * The upload activity the server lists: every processing job, and the transfers still holding a reservation.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const listedUploads = (slice: DataSlice): DataSlice["uploads"] =>
  slice.uploads.filter((upload) => upload.section === "Processing" || upload.state !== "committed")

/**
 * Build the data slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const data = (cast: Cast, now: number): DataSlice => {
  const { apps } = cast.platform
  const documents = apps.length * 300 - (apps.length > 5 ? 4 : 0)
  const uploads = uploadsOf(cast, now)
  const pass = (target: string, category: RetentionRun["category"], deleted: number): RetentionRun => ({
    target,
    category,
    ranAt: now - 17 * minute,
    deleted,
    complete: true,
    failure: null
  })
  const allocations = apps.map((app, index): typeof StorageAllocation.Type => {
    const bytes = (index + 1) * 1_345_210_900 % (7 * gigabyte)
    const reserved = uploads
      .filter((upload) => upload.section === "Transfer" && upload.scope === app.id)
      .reduce((total, upload) => total + upload.bytes, 0)

    return {
      id: app.id,
      app: app.slug,
      objects: 40 + index * 137,
      bytes,
      reserved,
      limit: defaultQuota,
      retained: index % 3 === 0 ? 7_812_451 : 0,
      principals: [
        { principal: "Owner", used: bytes - (index === 1 ? 52_000_000 : 0), reserved },
        ...index === 1 ? [{ principal: "Uploader 1", used: 52_000_000, reserved: 0 }] : []
      ]
    }
  })
  const objects = allocations.reduce((total, allocation) => total + allocation.objects, 0)
  const stored = allocations.reduce((total, allocation) => total + allocation.bytes, 0)

  return {
    allocations,
    uploads,
    placement: {
      enabled: apps.length > 0,
      attached: apps.length > 0,
      destination: "primary",
      state: "ready",
      revision: previewId("resource", 900_000),
      reason: null,
      pending: 0,
      retained: 0,
      until: null,
      files: apps.length === 0 ? [] : [
        { location: "primary", files: objects - 12, bytes: stored - 48_000_000 },
        { location: "local", files: 12, bytes: 48_000_000 }
      ]
    },
    recovery: cast.data.backups ? backupReport(now - 3 * hour) : {},
    suspended: [],
    retention: {
      policy: { ...defaultRetention, activity: 14 },
      revision: 3,
      defaults: defaultRetention,
      fixed: [
        { target: "core.idempotency", days: 7 },
        { target: "workflows.steps", days: 30 },
        { target: "core.share_sessions", days: 1 },
        { target: "identity.expired", days: 1 },
        { target: "notifications.expired", days: 1 },
        { target: "storage.uploads", days: 30 },
        { target: "storage.releaseNative", days: 1 / 24 },
        { target: "storage.sweepOrphans", days: 0 }
      ],
      runs: apps.length === 0 ? [] : [
        pass("events.outbox", "activity", 1204),
        pass("webhooks.deliveries", "activity", 86),
        { ...pass("integrations.executions", "activity", 500), complete: false },
        pass("workflows.runs", "runs", 42),
        pass("ai.requests", "usage", 0),
        { ...pass("ai.usage_days", "usage", 0), complete: false, failure: "EffectDrizzleQueryError" },
        pass("audit", "audit", 0),
        pass("storage.reclaimBlobs", "files", 23),
        pass("core.idempotency", "fixed", 318),
        pass("identity.expired", "fixed", 12),
        // A weekly sweep over the whole bucket can outlast one pass.
        { ...pass("storage.sweepOrphans", "fixed", 0), complete: false }
      ]
    },
    search: {
      generation: apps.length === 0 ? 0 : 32,
      documents,
      indexAgeMs: apps.length === 0 ? null : 12_000,
      failed: 0,
      rebuilds: apps.length === 0
        ? []
        : [{ phase: "complete", processed: documents, failed: 0, updatedAt: now - 3 * day }]
    },
    models: apps.length === 0 ? [] : [searchModel(now, documents)],
    cache: {
      profile: apps.length > 1 ? "valkey" : "local",
      hits: apps.length * 4_872,
      misses: apps.length * 21,
      evictions: apps.length > 5 ? 112 : apps.length,
      waits: 3,
      errors: 0,
      settingsTtlMs: minute,
      searchTtlMs: 15_000,
      capacity: 896,
      remoteHits: apps.length > 1 ? 74 : 0,
      remoteErrors: 0,
      loads: 32,
      size: Math.min(896, apps.length * 24)
    }
  }
}

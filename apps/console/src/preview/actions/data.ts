/**
 * The data domain's actions: backups and restores, suspended credentials, retention, uploads and processing, quotas,
 * file placement, the search index and its models, and the cache, named `data.<verb>`. Write handlers and the panel
 * use the same ones, so both replay after a reload.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { ResumableService } from "@envoyos/protocol/Recovery"
import type { RetentionPolicy } from "@envoyos/protocol/Retention"
import { Conflict, Invalid, Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { backupReport, type DataSlice } from "../world/data.ts"
import type { World } from "../world/World.ts"
import { find, replace } from "./records.ts"

type Upload = DataSlice["uploads"][number]
type Model = DataSlice["models"][number]

const hour = 3_600_000
const day = 86_400_000

const withData = (world: World, change: Partial<DataSlice>): World => ({
  ...world,
  data: { ...world.data, ...change }
})

const report = (world: World, fields: Record<string, number>): World =>
  withData(world, {
    recovery: {
      ...world.data.recovery,
      ...Object.fromEntries(Object.entries(fields).map(([key, value]) => ["external_core_" + key, value]))
    }
  })

/**
 * Take a backup now: the snapshot and the repository check pass. A server with no backup repository starts
 * reporting one.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const createBackup = Store.defineAction(
  "data.backUp",
  (world: World) =>
    Object.keys(world.data.recovery).length === 0
      ? Store.change(withData(world, { recovery: backupReport(world.now) }))
      : Store.change(report(world, {
        snapshot_ms: world.now,
        snapshot_last_ms: world.now,
        snapshot_status: 1,
        snapshot_reason: 0,
        check_ms: world.now,
        check_last_ms: world.now,
        check_status: 1,
        check_reason: 0,
        gap_seconds: 0
      }))
)

/**
 * Fail the latest snapshot with one of the reporter's reasons: 1 no disk space, 2 kit mismatch, 3 reader
 * credentials, 4 database, 5 roles, 6 repository.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const failBackup = Store.defineAction(
  "data.failBackup",
  (world: World, reason: number) =>
    Object.keys(world.data.recovery).length === 0
      ? Result.fail(new Missing({}))
      : Store.change(report(world, { snapshot_ms: world.now, snapshot_status: 0, snapshot_reason: reason }))
)

// A restore suspends the saved credentials it brought back, so the Credentials page shows one waiting.
const suspendFirstCredential = (world: World): World => ({
  ...world,
  access: {
    ...world.access,
    credentials: world.access.credentials.map((credential, index) =>
      index === 0 ? { ...credential, suspended: true } : credential
    )
  }
})

/**
 * Restore the latest point in an isolated rehearsal. The restore leaves agent, program and sync credentials, and
 * the first saved credential, suspended until the owner resumes or rotates them.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const restorePoint = Store.defineAction(
  "data.restore",
  (world: World) =>
    Object.keys(world.data.recovery).length === 0
      ? Result.fail(new Missing({}))
      : Store.change(withData(
        suspendFirstCredential(report(world, {
          restore_ms: world.now,
          restore_last_ms: world.now,
          restore_status: 1,
          restore_reason: 0,
          restore_latest: 1
        })),
        {
          suspended: [
            { service: "agent", suspended: 2 },
            { service: "program", suspended: 1 },
            { service: "sync", suspended: 1 }
          ]
        }
      ))
)

/**
 * Resume the suspended credentials of one service, with the count the owner reviewed. Nothing suspended fails
 * `Missing`; a changed count fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const resumeCredentials = Store.defineAction(
  "data.resume",
  (world: World, service: typeof ResumableService.Type, count: number) =>
    Result.flatMap(
      find(world.data.suspended, (each) => each.service === service),
      (suspended) =>
        suspended.suspended !== count
          ? Result.fail(new Conflict({}))
          : Store.change(
            withData(world, { suspended: world.data.suspended.filter((each) => each.service !== service) })
          )
    )
)

/**
 * Save a new retention policy at the revision the owner saw. A stale revision fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeRetention = Store.defineAction(
  "data.retention",
  (world: World, revision: number, policy: RetentionPolicy) =>
    world.data.retention.revision !== revision
      ? Result.fail(new Conflict({}))
      : Store.change(
        withData(world, { retention: { ...world.data.retention, policy, revision: revision + 1 } }),
        { resource: "settings", id: "retention", name: "settings.updated" }
      )
)

/**
 * Someone else saves the retention policy, so a form open at the old revision gets `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const touchRetention = Store.defineAction("data.touchRetention", (world: World) =>
  Store.change(withData(world, {
    retention: { ...world.data.retention, revision: world.data.retention.revision + 1 }
  })))

// Production's lifecycle names only an upload's end (completed, failed, expired, aborted). Pausing, resuming and
// processing steps announce `storage.upload.updated`; Console's liveKeys read the `upload` resource, not the name.
const setUpload = (
  world: World,
  id: string,
  change: (upload: Upload) => Result.Result<Upload, Conflict>,
  name: string
) =>
  Result.flatMap(
    find(world.data.uploads, (upload) => upload.id === id),
    (upload) =>
      Result.flatMap(change(upload), (next) =>
        Store.change(
          withData(world, { uploads: replace(world.data.uploads, (each) => each.id === id, () => next) }),
          { resource: "upload", id, name }
        ))
  )

/**
 * Pause or resume a pending upload.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const pauseUpload = Store.defineAction(
  "data.pauseUpload",
  (world: World, id: string, paused: boolean) =>
    setUpload(world, id, (upload) =>
      upload.section !== "Transfer" || upload.state !== (paused ? "pending" : "paused")
        ? Result.fail(new Conflict({}))
        : Result.succeed({ ...upload, state: paused ? "paused" : "pending" }), "storage.upload.updated")
)

/**
 * Move a processing job one step on, queued to running to completed. This is the "upload progressing" live event.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const advanceUpload = Store.defineAction(
  "data.advanceUpload",
  (world: World, id: string) =>
    setUpload(world, id, (upload) => {
      if (upload.section !== "Processing" || upload.state === "completed") return Result.fail(new Conflict({}))

      const state = upload.state === "running" ? "completed" : "running"

      return Result.succeed({
        ...upload,
        state,
        attempts: upload.attempts + (state === "running" ? 1 : 0),
        updated: world.now
      })
    }, "storage.upload.updated")
)

/**
 * Fail a processing job, so it needs attention.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const failUpload = Store.defineAction(
  "data.failUpload",
  (world: World, id: string) =>
    setUpload(world, id, (upload) =>
      upload.section !== "Processing"
        ? Result.fail(new Conflict({}))
        : Result.succeed({ ...upload, state: "failed", updated: world.now }), "storage.upload.failed")
)

/**
 * Complete a pending upload: its reservation leaves the list and its bytes move from reserved to stored.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const completeUpload = Store.defineAction(
  "data.completeUpload",
  (world: World, id: string) =>
    Result.flatMap(find(world.data.uploads, (upload) => upload.id === id), (upload) => {
      if (upload.section !== "Transfer" || upload.state !== "pending") return Result.fail(new Conflict({}))

      return Store.change(
        withData(world, {
          uploads: replace(world.data.uploads, (each) => each.id === id, () => ({ ...upload, state: "committed" })),
          allocations: replace(
            world.data.allocations,
            (allocation) => allocation.id === upload.scope,
            (allocation) => ({
              ...allocation,
              objects: allocation.objects + 1,
              bytes: allocation.bytes + upload.bytes,
              reserved: Math.max(0, allocation.reserved - upload.bytes),
              principals: allocation.principals.map((principal, index) =>
                index === 0
                  ? {
                    ...principal,
                    used: principal.used + upload.bytes,
                    reserved: Math.max(0, principal.reserved - upload.bytes)
                  }
                  : principal
              )
            })
          )
        }),
        { resource: "upload", id, name: "storage.upload.completed" }
      )
    })
)

/**
 * A new upload starts in the first app.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const startUpload = Store.defineAction(
  "data.startUpload",
  (world: World) =>
    Result.flatMap(find(world.cast.platform.apps, () => true), (app) => {
      const upload: Upload = {
        section: "Transfer",
        id: previewId("upload", 1_000_000 + world.data.uploads.length),
        app: app.slug,
        scope: app.id,
        bytes: 24_000_000,
        state: "pending",
        name: "Holiday photos.zip",
        created: world.now,
        expires: world.now + hour
      }

      return Store.change(
        withData(world, {
          uploads: [upload, ...world.data.uploads],
          allocations: replace(world.data.allocations, (allocation) => allocation.id === app.id, (allocation) => ({
            ...allocation,
            reserved: allocation.reserved + upload.bytes
          }))
        }),
        { resource: "upload", id: upload.id, name: "storage.upload.updated" }
      )
    })
)

/**
 * Set an app's storage quota. `previous` must be the quota the owner saw, or the change fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setQuota = Store.defineAction(
  "data.quota",
  (world: World, app: string, limit: number, previous: number) =>
    Result.flatMap(
      find(world.data.allocations, (allocation) => allocation.id === app || allocation.app === app),
      (allocation): Result.Result<Store.Change<World>, Conflict | Invalid> => {
        if (allocation.limit !== previous) return Result.fail(new Conflict({}))
        if (limit < allocation.bytes + allocation.reserved) return Result.fail(new Invalid({ field: "limit" }))

        return Store.change(
          withData(world, {
            allocations: replace(
              world.data.allocations,
              (each) => each.id === allocation.id,
              () => ({ ...allocation, limit })
            )
          }),
          { resource: "file", id: allocation.id, name: "storage.object.updated" }
        )
      }
    )
)

/**
 * Fill an app's storage to 95 percent of its quota, or empty it back to a tenth.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const fillStorage = Store.defineAction(
  "data.fill",
  (world: World, app: string, full: boolean) =>
    Result.flatMap(find(world.data.allocations, (allocation) => allocation.id === app), (allocation) => {
      const bytes = Math.round(allocation.limit * (full ? 0.95 : 0.1)) - allocation.reserved

      return Store.change(
        withData(world, {
          allocations: replace(world.data.allocations, (each) => each.id === app, () => ({
            ...allocation,
            bytes,
            principals: allocation.principals.map((principal, index) =>
              index === 0 ? { ...principal, used: bytes } : principal
            )
          }))
        }),
        { resource: "file", id: app, name: "storage.object.updated" }
      )
    })
)

/**
 * Start moving files to another destination, at the placement revision the owner saw.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const moveStorage = Store.defineAction(
  "data.move",
  (world: World, destination: "local" | "primary" | "release", revision: string) => {
    const { placement } = world.data
    if (placement.revision !== revision || placement.state === "moving") return Result.fail(new Conflict({}))

    const next = previewId("resource", Number.parseInt(revision.slice(-12), 16) + 1)
    if (destination === "release") {
      return Store.change(withData(world, { placement: { ...placement, revision: next, retained: 0, until: null } }))
    }

    return Store.change(withData(world, {
      placement: {
        ...placement,
        destination,
        state: "moving",
        revision: next,
        pending: world.data.uploads.filter((upload) => upload.state === "pending").length,
        until: null
      }
    }))
  }
)

/**
 * Finish the running move, or fail it.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const finishMove = Store.defineAction("data.finishMove", (world: World, failed: boolean) => {
  const { placement } = world.data
  if (placement.state !== "moving") return Result.fail(new Conflict({}))

  const total = placement.files.reduce(
    (sum, location) => ({ files: sum.files + location.files, bytes: sum.bytes + location.bytes }),
    { files: 0, bytes: 0 }
  )

  return Store.change(withData(world, {
    placement: failed
      ? { ...placement, state: "failed", reason: "Unavailable" }
      : {
        ...placement,
        state: "ready",
        reason: null,
        pending: 0,
        retained: total.files,
        until: world.now + 7 * day,
        files: [{ location: placement.destination, ...total }]
      }
  }))
})

/**
 * Start rebuilding the search index. A rebuild already running fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const rebuildSearch = Store.defineAction("data.rebuild", (world: World) => {
  const { search } = world.data
  if (search.rebuilds[0]?.phase === "running") return Result.fail(new Conflict({}))

  return Store.change(withData(world, {
    search: {
      ...search,
      rebuilds: [{ phase: "running" as const, processed: 0, failed: 0, updatedAt: world.now }, ...search.rebuilds]
        .slice(0, 5)
    }
  }))
})

/**
 * Finish the running rebuild: the index moves to a new generation, or the rebuild fails part way.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const finishRebuild = Store.defineAction("data.finishRebuild", (world: World, failed: boolean) => {
  const { search } = world.data
  const [running, ...earlier] = search.rebuilds

  if (running?.phase !== "running") return Result.fail(new Conflict({}))

  const processed = failed ? Math.floor(search.documents / 2) : search.documents
  const finished = {
    phase: failed ? "failed" as const : "complete" as const,
    processed,
    failed: failed ? 12 : 0,
    updatedAt: world.now
  }

  return Store.change(withData(world, {
    search: {
      ...search,
      generation: failed ? search.generation : search.generation + 1,
      indexAgeMs: failed ? search.indexAgeMs : 0,
      failed: finished.failed,
      rebuilds: [finished, ...earlier]
    }
  }))
})

/**
 * Start building a new embedding model for search. Another build in progress, or the same model, fails `Conflict`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const addModel = Store.defineAction(
  "data.addModel",
  (world: World, privacy: Model["privacy"]) => {
    const { models, search } = world.data
    const key = "ollama/nomic-embed-text/768"

    if (models.some((model) => model.state === "building" || model.key === key)) return Result.fail(new Conflict({}))

    const model: Model = {
      key,
      state: "building",
      profile: "search-embeddings",
      provider: "ollama",
      model: "nomic-embed-text",
      dimension: 768,
      privacy,
      created: world.now,
      activated: null,
      documents: search.documents,
      covered: 0,
      pending: search.documents,
      failed: 0,
      failures: []
    }

    return Store.change(withData(world, { models: [model, ...models] }))
  }
)

/**
 * Embed the next 500 documents of the building model. The last one fails five times and stays out of coverage.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const embedModel = Store.defineAction(
  "data.embed",
  (world: World) =>
    Result.flatMap(find(world.data.models, (model) => model.state === "building" && model.pending > 0), (model) => {
      const embedded = Math.min(500, model.pending)
      const pending = model.pending - embedded
      const failed = pending === 0 ? 1 : 0
      const next: Model = {
        ...model,
        pending,
        covered: model.covered + embedded - failed,
        failed,
        failures: failed
          ? [{ app: "drive", kind: "file", id: "scan-0042.pdf", reason: "The document has no text to embed." }]
          : []
      }

      return Store.change(withData(world, {
        models: replace(world.data.models, (each) => each.key === model.key, () => next)
      }))
    })
)

/**
 * Switch search to a fully built model. The active one starts retiring, and a retiring one is dropped.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const activateModel = Store.defineAction("data.activateModel", (world: World, key: string) => {
  const next = world.data.models.find((model) => model.key === key)
  if (!next || next.state !== "building" || next.pending > 0) return Result.fail(new Conflict({}))

  return Store.change(withData(world, {
    models: world.data.models.flatMap((model): ReadonlyArray<Model> =>
      model.key === key
        ? [{ ...model, state: "active", activated: world.now }]
        : model.state === "active"
        ? [{ ...model, state: "retiring" }]
        : model.state === "retiring"
        ? []
        : [model]
    )
  }))
})

/**
 * Queue a model's failed documents again: they count as pending, as the server does until the embed task retries them.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const retryModel = Store.defineAction("data.retryModel", (world: World, key: string) => {
  const target = world.data.models.find((model) => model.key === key)
  if (!target || target.state === "retiring") return Result.fail(new Conflict({}))

  return Store.change(withData(world, {
    models: world.data.models.map((model) =>
      model.key === key ? { ...model, pending: model.pending + model.failed, failed: 0, failures: [] } : model
    )
  }))
})

/**
 * Clear the cache: its entries go, and the counters start again.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const clearCache = Store.defineAction("data.clearCache", (world: World) =>
  Store.change(withData(world, {
    cache: {
      ...world.data.cache,
      hits: 0,
      misses: 0,
      evictions: 0,
      waits: 0,
      errors: 0,
      remoteHits: 0,
      loads: 0,
      size: 0
    }
  })))

/**
 * The cache's remote store fails, so reads fall back and the error counters climb.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const failCache = Store.defineAction("data.failCache", (world: World) =>
  Store.change(withData(world, {
    cache: {
      ...world.data.cache,
      errors: world.data.cache.errors + 14,
      remoteErrors: world.data.cache.remoteErrors + 14
    }
  })))

/**
 * Every data action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const dataActions: ReadonlyArray<Store.AnyAction<World>> = [
  createBackup,
  failBackup,
  restorePoint,
  resumeCredentials,
  changeRetention,
  touchRetention,
  pauseUpload,
  advanceUpload,
  failUpload,
  completeUpload,
  startUpload,
  setQuota,
  fillStorage,
  moveStorage,
  finishMove,
  rebuildSearch,
  finishRebuild,
  addModel,
  embedModel,
  activateModel,
  clearCache,
  failCache
]

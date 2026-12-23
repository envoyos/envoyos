/**
 * Workspace maintenance contracts: the installation, infrastructure, search models, caches and retention.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { EmbeddingDimension, Privacy } from "@envoyos/protocol/ai/Profiles"
import { Installation, ReleaseAction } from "@envoyos/protocol/Installation"
import { retentionCategories, RetentionPolicy } from "@envoyos/protocol/Retention"
import { Budget, FreshSignInRequired, Malformed } from "@envoyos/sdk/Errors"
import { JobStatus } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { FreshSignIn, OwnerSession } from "./Security.ts"

const error = operationErrors

const progress = Schema.Struct({
  phase: Schema.Literals(["running", "failed", "complete"]),
  processed: Schema.Int,
  failed: Schema.Int,
  updatedAt: Schema.Int
})

/**
 * The search document projection: its generation, document and failure counts, index age in milliseconds (`null`
 * before the first build) and the recent rebuilds, newest first.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SearchStatus = Schema.Struct({
  generation: Schema.Int,
  documents: Schema.Int,
  indexAgeMs: Schema.NullOr(Schema.Int),
  failed: Schema.Int,
  rebuilds: Schema.Array(progress)
})

const bytes = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

/**
 * Blocks or allows one capability for an installed app. The same shape is the request and the confirmed result.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CapabilityControl = Schema.Struct({
  app: Schema.NonEmptyString,
  capability: Schema.Literals(["storage", "mcp", "search", "apps"]),
  blocked: Schema.Boolean
})
const scheduleControl = Schema.Struct({
  app: Schema.NonEmptyString,
  id: Schema.String,
  revision: Schema.Int,
  paused: Schema.Boolean
})
const storageQuota = Schema.Struct({ stored: bytes, reserved: bytes, limit: bytes })

/**
 * The owner's retention policy and the last pass. `revision` is the `retention` setting's revision, which a change
 * must send back. `defaults` is the policy a new workspace starts with. `fixed` lists the protocol and security
 * windows the owner cannot change, in days. `runs` has one row per target the pass has run: `category` is the
 * policy field that sizes it, or `fixed`; `ranAt` is Unix milliseconds; `complete` is false when the target stopped
 * at its time budget or failed; and `failure` is the error tag of a failed target.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RetentionStatus = Schema.Struct({
  policy: RetentionPolicy,
  revision: Schema.Int,
  defaults: RetentionPolicy,
  fixed: Schema.Array(Schema.Struct({ target: Schema.String, days: Schema.Number })),
  runs: Schema.Array(Schema.Struct({
    target: Schema.String,
    category: Schema.Literals([...retentionCategories, "fixed"]),
    ranAt: Schema.Int,
    deleted: Schema.Int,
    complete: Schema.Boolean,
    failure: Schema.NullOr(Schema.String)
  }))
})

/**
 * A whole new policy with the last observed revision. A stale revision fails `Conflict`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RetentionChange = Schema.Struct({
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  policy: RetentionPolicy
})

const modelState = Schema.Literals(["building", "active", "retiring"])

/**
 * One search embedding model and its build progress. `key` is `<provider>/<model>/<dimension>`. `documents` counts
 * every semantic document, `covered` those with a current vector, `pending` the queued documents still to embed, and
 * `failed` those that failed 5 times, of which `failures` lists up to 20 with the last reason.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SearchModel = Schema.Struct({
  key: Schema.String,
  state: modelState,
  profile: Schema.String,
  provider: Schema.String,
  model: Schema.String,
  dimension: EmbeddingDimension,
  privacy: Privacy,
  created: Schema.Int,
  activated: Schema.NullOr(Schema.Int),
  documents: Schema.Int,
  covered: Schema.Int,
  pending: Schema.Int,
  failed: Schema.Int,
  failures: Schema.Array(Schema.Struct({
    app: Schema.String,
    kind: Schema.String,
    id: Schema.String,
    reason: Schema.NullOr(Schema.String)
  }))
})

/**
 * Cache counters since the server started, its profile, entry count and capacity, and the settings and search entry
 * lifetimes in milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CacheStatistics = Schema.Struct({
  profile: Schema.Literals(["local", "valkey", "redis"]),
  hits: Schema.Int,
  misses: Schema.Int,
  evictions: Schema.Int,
  waits: Schema.Int,
  errors: Schema.Int,
  settingsTtlMs: Schema.Int,
  searchTtlMs: Schema.Int,
  capacity: Schema.Int,
  remoteHits: Schema.Int,
  remoteErrors: Schema.Int,
  loads: Schema.Int,
  size: Schema.Int
})

/**
 * Owner operations for installation, workloads, cache diagnostics, search models and retention.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const workspaceMaintenance = HttpApiGroup.make("workspaceMaintenance").add(
  HttpApiEndpoint.get("installation", "/system/installation", { error, success: Schema.NullOr(Installation) }).annotate(
    OpenApi.Summary,
    "Read the current installation"
  ),
  HttpApiEndpoint.post("requestChange", "/system/installation", {
    error: [...error, FreshSignInRequired],
    payload: ReleaseAction,
    success: Installation
  }).annotate(OpenApi.Summary, "Request a release change for the installation"),
  HttpApiEndpoint.get("infrastructure", "/system/infrastructure/providers", {
    error,
    success: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        provider: Schema.String,
        status: Schema.String,
        detail: Schema.String,
        apps: Schema.Array(Schema.String),
        lastSuccess: Schema.NullOr(Schema.Int)
      })
    )
  }).annotate(OpenApi.Summary, "List infrastructure providers and their health"),
  HttpApiEndpoint.get("workloads", "/system/workloads", {
    error,
    success: Schema.Array(Schema.Struct({
      app: Schema.String,
      capabilities: Schema.Array(Schema.String),
      blocked: Schema.Array(Schema.String),
      storage: storageQuota,
      runs: Schema.Array(Schema.Struct({
        id: Schema.String,
        name: Schema.String,
        kind: Schema.Literals(["schedule", "workflow"]),
        status: JobStatus,
        startedAt: Schema.Int,
        finishedAt: Schema.NullOr(Schema.Int),
        trace: Schema.NullOr(Schema.String)
      })),
      schedules: Schema.Array(Schema.Struct({
        id: Schema.String,
        name: Schema.String,
        revision: Schema.Int,
        paused: Schema.Boolean,
        nextRun: Schema.NullOr(Schema.Int)
      }))
    }))
  }).annotate(OpenApi.Summary, "List each registered and installed application's workloads and capabilities"),
  HttpApiEndpoint.post("capability", "/system/workloads/capability", {
    error,
    payload: CapabilityControl,
    success: CapabilityControl
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Block or allow a capability for an application"),
  HttpApiEndpoint.post("schedule", "/system/workloads/schedule", {
    error,
    payload: scheduleControl,
    success: scheduleControl
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Pause or resume an application's schedule"),
  HttpApiEndpoint.post("quota", "/system/storage/quota", {
    error,
    payload: Schema.Struct({ app: Schema.NonEmptyString, limit: bytes, previous: bytes }),
    success: storageQuota
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Set an application's storage quota"),
  HttpApiEndpoint.get("cache", "/system/cache", {
    error,
    success: CacheStatistics
  }).annotate(OpenApi.Summary, "Read cache statistics"),
  HttpApiEndpoint.get("status", "/system/search/status", { error, success: SearchStatus }).annotate(
    OpenApi.Summary,
    "Read search index diagnostics"
  ),
  HttpApiEndpoint.post("rebuild", "/system/search/rebuild", {
    error,
    payload: Schema.Struct({
      restart: Schema.optionalKey(Schema.Boolean),
      batch: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
      steps: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 20 })))
    }),
    success: progress
  }).annotate(OpenApi.Summary, "Rebuild the search document projection from its providers"),
  HttpApiEndpoint.get("models", "/system/search/models", { error, success: Schema.Array(SearchModel) }).annotate(
    OpenApi.Summary,
    "List search embedding models and their coverage"
  ),
  HttpApiEndpoint.post("addModel", "/system/search/models", {
    error: [...error, Budget, Malformed],
    payload: Schema.Struct({ privacy: Privacy }),
    success: Schema.Array(SearchModel)
  }).middleware(FreshSignIn).annotate(
    OpenApi.Summary,
    "Start building the model assigned to search embeddings, and embed every semantic document with it"
  ),
  // The key travels in the body: it holds "/" and ":", which Ingress refuses in a path.
  HttpApiEndpoint.post("activateModel", "/system/search/models/activate", {
    error,
    payload: Schema.Struct({ key: Schema.NonEmptyString.check(Schema.isMaxLength(512)) }),
    success: Schema.Array(SearchModel)
  }).annotate(OpenApi.Summary, "Switch semantic search to a fully built model"),
  HttpApiEndpoint.post("retryModel", "/system/search/models/retry", {
    error,
    payload: Schema.Struct({ key: Schema.NonEmptyString.check(Schema.isMaxLength(512)) }),
    success: Schema.Array(SearchModel)
  }).annotate(OpenApi.Summary, "Embed a model's failed documents again"),
  HttpApiEndpoint.get("retention", "/system/retention", { error, success: RetentionStatus }).annotate(
    OpenApi.Summary,
    "Read how long history is kept and the last retention pass"
  ),
  HttpApiEndpoint.post("changeRetention", "/system/retention", {
    error,
    payload: RetentionChange,
    success: Schema.Struct({ revision: Schema.Int })
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Change how long history is kept")
).middleware(OwnerSession)

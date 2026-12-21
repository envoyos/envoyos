/**
 * Workspace settings, search and maintenance contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { embeddingDimension, privacy } from "@envoyos/protocol/ai/Profiles"
import { installation, releaseAction } from "@envoyos/protocol/Installation"
import { retentionCategories, RetentionPolicy } from "@envoyos/protocol/Retention"
import { Budget, FreshSignInRequired, Malformed } from "@envoyos/sdk/Errors"
import { JobStatus } from "@envoyos/sdk/Jobs"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { FreshSignIn, MemberSession, OwnerSession, Public, Surface } from "./Security.ts"

const error = operationErrors
const params = { key: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._-]{1,128}$/)) }
const change = {
  scope: Schema.Literals(["owner", "application", "device"]),
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
}
// Each key has its own schema, which the server checks on every read and write.
const value = Schema.Json.annotate({
  description: "Open by design: the setting key's own schema validates the value on the server."
})
const setting = Schema.Struct({
  key: Schema.String,
  revision: Schema.Int,
  value,
  source: Schema.Literals(["device", "application", "owner", "default"])
})
const item = Schema.Struct({
  app: Schema.String,
  kind: Schema.String,
  id: Schema.String,
  title: Schema.String,
  snippet: Schema.String,
  link: Schema.String
})
const options = {
  query: Schema.NonEmptyString.check(Schema.isMaxLength(256), Schema.isPattern(/^[^\0]*\S[^\0]*$/)),
  limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 }))),
  offset: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 200 })))
}

const read = HttpApiEndpoint.get("read", "/settings/:key", { params, error, success: setting }).annotate(
  OpenApi.Summary,
  "Read the effective setting and current revision"
)
const write = HttpApiEndpoint.post("write", "/settings/:key", {
  params,
  payload: Schema.Struct({ ...change, value }),
  error,
  success: setting
}).annotate(OpenApi.Summary, "Set a scoped override with the last observed revision")
const reset = HttpApiEndpoint.post("reset", "/settings/:key/reset", {
  params,
  payload: Schema.Struct(change),
  error,
  success: setting
}).annotate(OpenApi.Summary, "Remove a scoped override with the last observed revision")
// `semantic: "unavailable"` marks a lexical-only answer because the embedding provider failed.
const found = Schema.Struct({
  items: Schema.Array(item),
  count: Schema.Int,
  semantic: Schema.optionalKey(Schema.Literal("unavailable"))
})
const find = HttpApiEndpoint.post("find", "/search", { payload: Schema.Struct(options), success: found, error })
  .annotate(OpenApi.Summary, "Find currently authorized records")

/**
 * Creates the settings and search endpoints of one application for its owner and admitted guests.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workspaceGroup = <const App extends string>(app: App) =>
  HttpApiGroup.make(`workspace:${app}`).add(read, write, reset, find).middleware(MemberSession).annotate(Surface, app)
    .annotate(
      OpenApi.Description,
      `Send the __Host-${app} session cookie, and the CSRF proof as x-csrf on POST. Application settings include timezone, search.enabled, search.semantic and integration.credential.`
    )

/**
 * The system settings endpoints. A Home guest reads and writes only its own `ui.home` layout. Only the owner sets
 * owner defaults.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const systemSettings = HttpApiGroup.make("workspace:system").add(read, write, reset).middleware(MemberSession)
  .annotate(OpenApi.Description, "Send the __Host-system session cookie, and the CSRF proof as x-csrf on POST.")

/**
 * Owner search across every application that enables it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workspaceSearch = HttpApiGroup.make("workspaceSearch").add(find).middleware(OwnerSession).annotate(
  OpenApi.Description,
  "Send the __Host-system session cookie, and the CSRF proof as x-csrf."
)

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
  capability: Schema.Literals(["storage", "mcp", "search"]),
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
  dimension: embeddingDimension,
  privacy,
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
 * @category models
 * @since 0.0.1
 */
export const workspaceMaintenance = HttpApiGroup.make("workspaceMaintenance").add(
  HttpApiEndpoint.get("installation", "/system/installation", { error, success: Schema.NullOr(installation) }).annotate(
    OpenApi.Summary,
    "Read the current installation"
  ),
  HttpApiEndpoint.post("requestChange", "/system/installation", {
    error: [...error, FreshSignInRequired],
    payload: releaseAction,
    success: installation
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
    payload: Schema.Struct({ privacy }),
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

/**
 * Share-host search limited to explicitly listed files. The `publicSearchEnabled` setting of each application gates
 * it, so an application that leaves it off contributes nothing.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const publicSearch = HttpApiGroup.make("publicSearch").add(
  HttpApiEndpoint.post("published", "/search", { payload: Schema.Struct(options), error, success: found }).annotate(
    OpenApi.Summary,
    "Search file names explicitly listed by the owner, on the share host only"
  )
).middleware(Public).annotate(
  OpenApi.Description,
  "Needs no credential. Each application that turns on publicSearchEnabled lists only the files its owner published."
)

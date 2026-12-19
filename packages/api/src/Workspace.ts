/**
 * Workspace settings, search and maintenance contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installation, releaseAction } from "@envoyos/protocol/Installation"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { conflict, invalid, unauthorized, unavailable } from "./Contract.ts"

const error = [
  invalid,
  unauthorized,
  conflict,
  unavailable
]
const params = { key: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._-]{1,128}$/)) }
const change = {
  scope: Schema.Literals(["owner", "application", "device"]),
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
}
const setting = Schema.Struct({
  key: Schema.String,
  revision: Schema.Int,
  value: Schema.Unknown,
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

/**
 * Creates app-scoped settings and search endpoints.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const workspaceGroup = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.get("read", "/settings/:key", { params, error, success: setting }).annotate(
      OpenApi.Summary,
      "Read the effective setting and current revision"
    ),
    HttpApiEndpoint.post("write", "/settings/:key", {
      params,
      payload: Schema.Struct({ ...change, value: Schema.Unknown }),
      error,
      success: setting
    }).annotate(OpenApi.Summary, "Set a scoped override with the last observed revision"),
    HttpApiEndpoint.post("reset", "/settings/:key/reset", {
      params,
      payload: Schema.Struct(change),
      error,
      success: setting
    }),
    HttpApiEndpoint.post("find", "/search", {
      payload: Schema.Struct(options),
      success: Schema.Struct({ items: Schema.Array(item), count: Schema.Int }),
      error
    }).annotate(OpenApi.Summary, "Find currently authorized records")
  ).annotate(
    OpenApi.Description,
    "Send the app session and CSRF proof on POST. Only system sessions can set owner defaults. Application settings include timezone, search.enabled, search.semantic and integration.credential."
  )

const progress = Schema.Struct({
  model: Schema.String,
  phase: Schema.Literals(["running", "failed", "complete"]),
  processed: Schema.Int,
  failed: Schema.Int,
  updatedAt: Schema.Int
})
const diagnostics = Schema.Struct({
  activeModel: Schema.String,
  dimension: Schema.Int,
  generation: Schema.Int,
  documents: Schema.Int,
  covered: Schema.Int,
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
  name: Schema.NonEmptyString,
  paused: Schema.Boolean
})
const storageQuota = Schema.Struct({ stored: bytes, reserved: bytes, limit: bytes })
const model = Schema.Literals(["fixture-v1", "fixture-v2"])

/**
 * Owner operations for cache diagnostics and search model activation.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const maintenance = HttpApiGroup.make("workspaceMaintenance").add(
  HttpApiEndpoint.get("installation", "/system/installation", { error, success: Schema.NullOr(installation) }),
  HttpApiEndpoint.post("requestChange", "/system/installation", {
    error: [...error, Schema.TaggedStruct("FreshSignInRequired", {}).annotate({ httpApiStatus: 403 })],
    payload: releaseAction,
    success: installation
  }),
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
  }),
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
        status: Schema.Literals(["running", "completed", "failed", "interrupted"]),
        startedAt: Schema.Int,
        finishedAt: Schema.NullOr(Schema.Int),
        trace: Schema.NullOr(Schema.String)
      })),
      schedules: Schema.Array(Schema.Struct({
        name: Schema.String,
        enabled: Schema.Boolean,
        paused: Schema.Boolean,
        nextRun: Schema.NullOr(Schema.Int)
      }))
    }))
  }),
  HttpApiEndpoint.post("capability", "/system/workloads/capability", {
    error,
    payload: CapabilityControl,
    success: CapabilityControl
  }),
  HttpApiEndpoint.post("schedule", "/system/workloads/schedule", {
    error,
    payload: scheduleControl,
    success: scheduleControl
  }),
  HttpApiEndpoint.post("quota", "/system/storage/quota", {
    error,
    payload: Schema.Struct({ app: Schema.NonEmptyString, limit: bytes, previous: bytes }),
    success: storageQuota
  }),
  HttpApiEndpoint.get("cache", "/system/cache", {
    error,
    success: Schema.Struct({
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
  }),
  HttpApiEndpoint.get("status", "/system/search/status", { error, success: diagnostics }),
  HttpApiEndpoint.post("rebuild", "/system/search/rebuild", {
    error,
    payload: Schema.Struct({
      model,
      restart: Schema.optionalKey(Schema.Boolean),
      batch: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
      steps: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 20 })))
    }),
    success: progress
  }),
  HttpApiEndpoint.post("activate", "/system/search/activate", {
    error,
    payload: Schema.Struct({ model }),
    success: diagnostics
  })
)

/**
 * Share-host search limited to explicitly listed files.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const publicSearch = HttpApiGroup.make("publicSearch").add(
  HttpApiEndpoint.post("published", "/search", {
    payload: Schema.Struct(options),
    error,
    success: Schema.Struct({ items: Schema.Array(item), count: Schema.Int })
  }).annotate(OpenApi.Summary, "Search file names explicitly listed by the owner, on the share host only")
)

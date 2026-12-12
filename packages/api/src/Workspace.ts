/**
 * Workspace settings, search and maintenance contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema as S } from "effect"
import { HttpApiEndpoint as Endpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { conflict, invalid, unauthorized, unavailable } from "./Contract.ts"

const error = [
  invalid,
  unauthorized,
  conflict,
  unavailable
]
const params = { key: S.String.check(S.isPattern(/^[a-zA-Z0-9._-]{1,128}$/)) }
const change = {
  scope: S.Literals(["owner", "application", "device"]),
  revision: S.Int.check(S.isGreaterThanOrEqualTo(0))
}
const setting = S.Struct({
  key: S.String,
  revision: S.Int,
  value: S.Unknown,
  source: S.Literals(["device", "application", "owner", "default"])
})
const item = S.Struct({
  app: S.String,
  kind: S.String,
  id: S.String,
  title: S.String,
  snippet: S.String,
  link: S.String
})
const options = {
  query: S.NonEmptyString.check(S.isMaxLength(256), S.isPattern(/^[^\0]*\S[^\0]*$/)),
  limit: S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 50 }))),
  offset: S.optionalKey(S.Int.check(S.isBetween({ minimum: 0, maximum: 200 })))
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
    Endpoint.get("read", "/settings/:key", { params, error, success: setting }).annotate(
      OpenApi.Summary,
      "Read the effective setting and current revision"
    ),
    Endpoint.post("write", "/settings/:key", {
      params,
      payload: S.Struct({ ...change, value: S.Unknown }),
      error,
      success: setting
    }).annotate(OpenApi.Summary, "Set a scoped override with the last observed revision"),
    Endpoint.post("reset", "/settings/:key/reset", { params, payload: S.Struct(change), error, success: setting }),
    Endpoint.post("find", "/search", {
      payload: S.Struct(options),
      success: S.Struct({ items: S.Array(item), count: S.Int }),
      error
    }).annotate(OpenApi.Summary, "Find currently authorized records")
  ).annotate(
    OpenApi.Description,
    "Send the app session and CSRF proof on POST. Only system sessions can set owner defaults. Application settings include timezone, search.enabled, search.semantic and integration.credential."
  )

const progress = S.Struct({
  model: S.String,
  phase: S.Literals(["running", "failed", "complete"]),
  processed: S.Int,
  failed: S.Int,
  updatedAt: S.Int
})
const diagnostics = S.Struct({
  activeModel: S.String,
  dimension: S.Int,
  generation: S.Int,
  documents: S.Int,
  covered: S.Int,
  indexAgeMs: S.NullOr(S.Int),
  failed: S.Int,
  rebuilds: S.Array(progress)
})
const model = S.Literals(["fixture-v1", "fixture-v2"])

/**
 * Owner operations for cache diagnostics and search model activation.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const maintenance = HttpApiGroup.make("workspaceMaintenance").add(
  Endpoint.get("cache", "/system/cache", {
    error,
    success: S.Struct({
      profile: S.Literals(["local", "valkey"]),
      hits: S.Int,
      misses: S.Int,
      evictions: S.Int,
      waits: S.Int,
      errors: S.Int,
      remoteHits: S.Int,
      remoteErrors: S.Int,
      loads: S.Int,
      size: S.Int
    })
  }),
  Endpoint.get("status", "/system/search/status", { error, success: diagnostics }),
  Endpoint.post("rebuild", "/system/search/rebuild", {
    error,
    payload: S.Struct({
      model,
      restart: S.optionalKey(S.Boolean),
      batch: S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 100 }))),
      steps: S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 20 })))
    }),
    success: progress
  }),
  Endpoint.post("activate", "/system/search/activate", { error, payload: S.Struct({ model }), success: diagnostics })
)

/**
 * Share-host search limited to explicitly listed files.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const publicSearch = HttpApiGroup.make("publicSearch").add(
  Endpoint.post("published", "/search", {
    payload: S.Struct(options),
    error,
    success: S.Struct({ items: S.Array(item), count: S.Int })
  }).annotate(OpenApi.Summary, "Search file names explicitly listed by the owner, on the share host only")
)

/**
 * Application settings and permission-aware search contracts. They stay apart from the maintenance contracts, whose
 * release and job schemas a browser that only reads its settings never needs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { HomeOrigin, MemberSession, OwnerSession, Public, Surface } from "./Security.ts"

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
 * @category constructors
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
 * @category groups
 * @since 0.0.1
 */
export const systemSettings = HttpApiGroup.make("workspace:system").add(read, write, reset).middleware(MemberSession)
  .annotate(OpenApi.Description, "Send the __Host-system session cookie, and the CSRF proof as x-csrf on POST.")

/**
 * Owner search across every application that enables it.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const workspaceSearch = HttpApiGroup.make("workspaceSearch").add(find).middleware(OwnerSession).annotate(
  HomeOrigin,
  true
).annotate(
  OpenApi.Description,
  "Send the __Host-system session cookie, and the CSRF proof as x-csrf."
)

/**
 * Share-host search limited to explicitly listed files. The `publicSearchEnabled` setting of each application gates
 * it, so an application that leaves it off contributes nothing.
 *
 * @stability unstable
 * @category groups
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

/**
 * Reference resolution: the signed batch Core sends to a provider's `/envoyos/resolve`, the answer Core gives a caller
 * for each reference, and the route an app backend serves to its own frontend. Browser-safe.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { Forbidden, Invalid, PayloadTooLarge, RateLimited, Unauthorized, Unavailable } from "./Errors.ts"
import { RecordId, Reference, resourceName } from "./Resource.ts"
import { Projection } from "./Search.ts"

/**
 * The most references one resolution request carries, whether an app asks Core or Core asks a provider.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const maxReferences = 50

/**
 * The reference resolution protocol a provider speaks, declared as `resources[].resolve` in its manifest. Any change
 * to the query or the reply, an added field included, bumps it and both tags in `resolveTags`, since both sides
 * decode strictly.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const resolveProtocol = 1 as const

/**
 * The HMAC domain tags of protocol 1: Core signs the `ResolveQuery` body after `query`, and the provider signs its
 * `ResolveReply` body after `reply`.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const resolveTags = { query: "envoyos:resolve:1:", reply: "envoyos:resolved:1:" } as const

/**
 * What the viewer may do with a record, as its provider decides. `none` hides the title.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Access = Schema.Literals(["none", "read", "write"])

/**
 * The person a resolution is for: the owner or a guest, by principal id.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Viewer = Schema.Struct({ kind: Schema.Literals(["owner", "guest"]), id: Schema.NonEmptyString })

/**
 * The person a resolution is for.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Viewer = typeof Viewer.Type

/**
 * One of the provider's own records in a resolve query. The app is implied by the installation Core signs for.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LocalReference = Schema.Struct({ kind: resourceName, id: RecordId })

/**
 * The body Core signs with `resolveTags.query` and posts to the provider's `/envoyos/resolve`. `at` is Core's
 * clock in Unix milliseconds. The provider refuses a query more than ten seconds away from its own clock.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ResolveQuery = Schema.Struct({
  viewer: Viewer,
  references: Schema.Array(LocalReference).check(Schema.isMinLength(1), Schema.isMaxLength(maxReferences)),
  at: Schema.Int,
  nonce: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(64))
})

/**
 * What a provider says about one record it found. `path` follows the search projection rules, so it stays on the
 * provider's origin.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Answer = Schema.Struct({
  access: Access,
  title: Projection.fields.title,
  path: Schema.optionalKey(Projection.fields.path),
  revision: Schema.optionalKey(Projection.fields.revision),
  mediaType: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[\w.+-]+\/[\w.+-]+$/), Schema.isMaxLength(255)))
})

/**
 * What a provider says about one record it found.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Answer = typeof Answer.Type

/**
 * The provider's answer for one queried record. A record it does not have is `found: false` with nothing else.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Resolved = Schema.Union([
  Schema.Struct({ ...LocalReference.fields, found: Schema.Literal(false) }),
  Schema.Struct({ ...LocalReference.fields, found: Schema.Literal(true), ...Answer.fields })
])

/**
 * The provider's reply, signed with `resolveTags.reply`. It echoes the query's nonce and answers every
 * queried record in query order.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ResolveReply = Schema.Struct({
  nonce: ResolveQuery.fields.nonce,
  items: Schema.Array(Resolved).check(Schema.isMaxLength(maxReferences))
})

/**
 * How Core answers one reference:
 *
 * - `ok`: the viewer may see the record. `stale` marks a title from the search index, given to the owner when the
 *   provider did not answer in time.
 * - `missing`: the provider has no such record, or no such resolvable kind.
 * - `denied`: the viewer or the calling app may not see it.
 * - `unavailable`: the provider is not running or did not answer.
 *
 * Only `ok` carries a title or a URL.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Resolution = Schema.Struct({
  reference: Reference,
  state: Schema.Literals(["ok", "missing", "denied", "unavailable"]),
  app: Schema.Struct({ name: Schema.String, icon: Schema.optionalKey(Schema.String) }),
  access: Access,
  title: Schema.optionalKey(Schema.String),
  url: Schema.optionalKey(Schema.String),
  mediaType: Schema.optionalKey(Schema.String),
  stale: Schema.optionalKey(Schema.Literal(true))
})

/**
 * How Core answers one reference.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Resolution = typeof Resolution.Type

/**
 * Asks Core to resolve up to 50 references. The answer keeps their order.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ResolveRequest = Schema.Struct({
  references: Schema.Array(Reference).check(Schema.isMinLength(1), Schema.isMaxLength(maxReferences))
})

/**
 * Core's answer, one resolution per requested reference, in request order.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Resolutions = Schema.Struct({ items: Schema.Array(Resolution) })

/**
 * The route an app backend serves its own frontend at `POST /api/envoyos/references/resolve`. The backend resolves
 * through Core with the signed-in session, so the frontend sees only what that person may see.
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const references = HttpApiGroup.make("references").add(
  HttpApiEndpoint.post("resolve", "/api/envoyos/references/resolve", {
    payload: ResolveRequest,
    success: Resolutions,
    error: [Invalid, Unauthorized, Forbidden, PayloadTooLarge, RateLimited, Unavailable]
  }).annotate(OpenApi.Summary, "Show the title and link of up to 50 references")
)

/**
 * Session wire format for an authenticated application prefix.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { Forbidden, PayloadTooLarge, RateLimited, Unauthorized, Unavailable } from "./Errors.ts"
import { InstallationId } from "./Identifiers.ts"

/**
 * The signed-in owner or guest. `fresh` is true while the owner's last verification is recent enough for sensitive
 * actions.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Actor = Schema.Struct({
  id: Schema.NonEmptyString,
  kind: Schema.Literals(["owner", "guest"]),
  fresh: Schema.Boolean
})

/**
 * Decoded signed-in actor.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Actor = typeof Actor.Type

/**
 * Keep the proof in the current browser session. Never put it in a URL or serialized page state.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Session = Schema.Struct({
  actor: Actor,
  csrf: Schema.NonEmptyString
})

/**
 * Decoded authenticated session.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Session = typeof Session.Type

/**
 * Read the signed-in actor from the server that owns the current grant. A guest without a grant for the app fails
 * `Forbidden` and stays signed in.
 * @stability unstable
 * @category endpoints
 * @since 0.0.1
 */
export const sessionEndpoint = HttpApiEndpoint.get("session", "/session", {
  success: Session,
  error: [Unauthorized, Forbidden, PayloadTooLarge, RateLimited, Unavailable]
}).annotate(OpenApi.Summary, "Read the current app session and CSRF proof")

/**
 * Mount only the session endpoint under a group chosen by the caller.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sessionGroup = <const Id extends string>(id: Id) => HttpApiGroup.make(id).add(sessionEndpoint)

/**
 * Decode a verified launch with the product's own summary. The revision identifies
 * the grant. Display edits use their separate optimistic concurrency revision.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const bootstrapSchema = <S extends Schema.Schema<Schema.Json>>(summary: S) => Schema.Struct({
  version: Schema.Literal(1),
  ...Session.fields,
  installation: InstallationId,
  grants: Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(128)),
  revision: Schema.NonEmptyString,
  display: Schema.Struct({
    revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
    values: Schema.Record(Schema.String, Schema.Json).annotate({
      description: "Open by design: display values that each application defines."
    })
  }),
  summary: Schema.optionalKey(summary.check(Schema.makeFilter((value) => {
    const json = JSON.stringify(value)
    return json !== undefined && new TextEncoder().encode(json).length <= 8192
  })))
})

/**
 * Session wire format for an authenticated application prefix.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

/**
 * Keep the proof in the current browser session. Never put it in a URL or serialized page state.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Session = Schema.Struct({
  actor: Schema.Struct({
    id: Schema.NonEmptyString,
    kind: Schema.Literals(["owner", "guest"]),
    fresh: Schema.Boolean
  }),
  csrf: Schema.NonEmptyString
})

/**
 * Decoded authenticated session.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Session = typeof Session.Type

const requestId = { requestId: Schema.String }

/**
 * Read the signed-in actor from the server that owns the current grant.
 * @stability unstable
 * @category endpoints
 * @since 0.0.1
 */
export const sessionEndpoint = HttpApiEndpoint.get("session", "/session", {
  success: Session,
  error: [
    Schema.TaggedStruct("Unauthorized", {}).annotate({ httpApiStatus: 401 }),
    Schema.TaggedStruct("PayloadTooLarge", requestId).annotate({ httpApiStatus: 413 }),
    Schema.TaggedStruct("RateLimited", requestId).annotate({ httpApiStatus: 429 }),
    Schema.TaggedStruct("Unavailable", requestId).annotate({ httpApiStatus: 503 })
  ]
}).annotate(OpenApi.Summary, "Read the current app session and CSRF proof")

/**
 * Mount only the session endpoint under a group chosen by the caller.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const sessionGroup = <const Id extends string>(id: Id) => HttpApiGroup.make(id).add(sessionEndpoint)

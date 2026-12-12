/**
 * Server-sent invalidations. Fetch the current value through the authorized resource API.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"
import { unauthorized, unavailable } from "./Contract.ts"

/**
 * Identifies the changed resource without exposing its contents.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LiveHint = Schema.Struct({
  app: Schema.NonEmptyString,
  resource: Schema.NonEmptyString,
  id: Schema.NonEmptyString,
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  name: Schema.NonEmptyString
})

/**
 * Refresh active views when individual hints may be missing. Stop on revocation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const LiveMessage = Schema.Union([
  LiveHint,
  Schema.Struct({ refresh: Schema.Literal(true) }),
  Schema.Struct({ revoked: Schema.Literal(true) })
])

const filter = Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._:-]{1,160}$/)))

/**
 * Opens a credentialed SSE stream for one application. Filters can narrow access only.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const liveGroup = (id: string) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.get("subscribe", "/live", {
      query: { resource: filter, id: filter },
      success: HttpApiSchema.StreamSse({ data: LiveMessage, keepAlive: "5 seconds" }),
      error: [unauthorized, unavailable]
    }).annotate(OpenApi.Summary, "Refresh authorized resources on change, reconnect or overflow")
  )

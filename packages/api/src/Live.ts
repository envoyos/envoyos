/**
 * Server-sent invalidations. Fetch the current value through the authorized resource API.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { LiveMessage } from "@envoyos/sdk/Live"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"
import { unauthorized, unavailable } from "./Contract.ts"

export { LiveHint, LiveMessage } from "@envoyos/sdk/Live"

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

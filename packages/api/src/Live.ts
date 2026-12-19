/**
 * Server-sent invalidations. Fetch the current value through the authorized resource API.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { LiveMessage } from "@envoyos/sdk/Live"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { MemberSession, OwnerSession, Surface } from "./Security.ts"

export { LiveHint, LiveMessage } from "@envoyos/sdk/Live"

const filter = Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9._:-]{1,160}$/)))

const subscribe = HttpApiEndpoint.get("subscribe", "/live", {
  query: { resource: filter, id: filter },
  success: HttpApiSchema.StreamSse({ data: LiveMessage, keepAlive: "5 seconds" }),
  error: operationErrors
}).annotate(OpenApi.Summary, "Refresh authorized resources on change, reconnect or overflow")

const cookie = (app: string) => "Send the __Host-" + app + " session cookie."

/**
 * Opens a credentialed SSE stream for one application, for the owner and admitted guests. Filters can narrow access
 * only. The group is named `live:<app>`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const liveGroup = <const App extends string>(app: App) =>
  HttpApiGroup.make(`live:${app}`).add(subscribe).middleware(MemberSession).annotate(Surface, app).annotate(
    OpenApi.Description,
    cookie(app)
  )

/**
 * Opens the owner's SSE stream for system views. Guests are refused.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const systemLive = HttpApiGroup.make("live:system").add(subscribe).middleware(OwnerSession).annotate(
  OpenApi.Description,
  cookie("system")
)

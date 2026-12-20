/**
 * Authenticated browser performance and error ingestion.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { batch } from "@envoyos/protocol/BrowserTelemetry"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { MemberSession, Surface } from "./Security.ts"

/**
 * Browser observations use the same session and CSRF proof as other app writes. A batch from another release fails
 * `Conflict`, and a batch over the per-minute budget fails `RateLimited`. The group is named `browser:<app>`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const browserGroup = <const App extends string>(app: App) =>
  HttpApiGroup.make(`browser:${app}`).add(
    HttpApiEndpoint.post("report", "/telemetry/browser", {
      payload: batch,
      success: Schema.Struct({ accepted: Schema.Int }),
      error: operationErrors
    }).annotate(OpenApi.Summary, "Report a batch of browser performance and error observations")
  ).middleware(MemberSession).annotate(Surface, app).annotate(
    OpenApi.Description,
    "Send the __Host-" + app + " session cookie, and x-csrf on POST."
  )

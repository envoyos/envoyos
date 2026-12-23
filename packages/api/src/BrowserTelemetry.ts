/**
 * Browser performance and error ingestion: session-bound for apps, anonymous for share recipients.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Batch } from "@envoyos/protocol/BrowserTelemetry"
import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors } from "./Contract.ts"
import { HomeOrigin, MemberSession, Public, Surface } from "./Security.ts"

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
      payload: Batch,
      success: Schema.Struct({ accepted: Schema.Int }),
      error: operationErrors
    }).annotate(OpenApi.Summary, "Report a batch of browser performance and error observations")
  ).middleware(MemberSession).annotate(Surface, app).annotate(HomeOrigin, app === "system").annotate(
    OpenApi.Description,
    "Send the __Host-" + app + " session cookie, and x-csrf on POST."
  )

/**
 * Share recipients have no session, so the share host takes anonymous batches at `/telemetry/browser`. Unknown fields
 * fail the request, a batch from another platform version fails `Conflict`, and the ingress `telemetry` bucket bounds
 * each caller.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const shareBrowser = HttpApiGroup.make("share:browser").add(
  HttpApiEndpoint.post("report", "/telemetry/browser", {
    payload: Batch,
    success: Schema.Struct({ accepted: Schema.Int }),
    error: operationErrors
  }).annotate(OpenApi.Summary, "Report a batch of browser observations from a share recipient")
    .annotate(HttpApi.PayloadParseOptions, { onExcessProperty: "error" })
).middleware(Public)

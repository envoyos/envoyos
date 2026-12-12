/**
 * Authenticated browser performance and error ingestion.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { batch } from "@envoyos/protocol/BrowserTelemetry"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import { unauthorized, unavailable } from "./Contract.ts"

/**
 * Browser observations use the same session and CSRF proof as other app writes.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const browserGroup = <const Name extends string>(name: Name) =>
  HttpApiGroup.make(name).add(HttpApiEndpoint.post("report", "/telemetry/browser", {
    payload: batch,
    success: Schema.Struct({ accepted: Schema.Int }),
    error: [
      unauthorized,
      unavailable,
      Schema.TaggedStruct("Limited", {}).annotate({ httpApiStatus: 429 }),
      Schema.TaggedStruct("Conflict", {}).annotate({ httpApiStatus: 409 })
    ]
  }))

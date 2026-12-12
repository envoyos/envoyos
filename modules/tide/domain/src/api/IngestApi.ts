/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { IngestReceipt } from "../capture/Capture.ts"
import { Forbidden, InvalidRequest } from "../Errors.ts"

/**
 * `POST /tide/ingest`: a gzipped `CaptureBatch` (JSON) from the extension, with a device token holding `ingest`. The
 * batch is stored as sent and parsed in the background; the answer says what was kept.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class IngestApi extends HttpApiGroup.make("ingest").add(
  HttpApiEndpoint.post("upload", "/ingest", {
    payload: Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array({ contentType: "application/gzip" })),
    success: IngestReceipt,
    error: [Forbidden, InvalidRequest]
  })
).middleware(Authentication) {}

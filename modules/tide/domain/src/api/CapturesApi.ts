/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { CaptureHealth } from "../capture/CaptureHealth.ts"
import { Rebuild } from "../capture/Rebuild.ts"
import { Forbidden } from "../Errors.ts"

/**
 * How the extension's captures are going, for Settings: a browser's session or a device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class CapturesApi extends HttpApiGroup.make("captures").add(
  HttpApiEndpoint.get("health", "/captures/health", { success: CaptureHealth, error: Forbidden }),
  HttpApiEndpoint.get("rebuilds", "/captures/rebuilds", { success: Schema.Array(Rebuild), error: Forbidden })
).middleware(Authentication) {}

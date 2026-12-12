/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden, InvalidRequest } from "../Errors.ts"
import { OverlayAnswer } from "../overlay/Overlay.ts"

/**
 * tide inside X: for the posts and authors in view (`postIds` and `handles`, each comma-separated, at most 50), the
 * open suggestion answering each post, the suggestion a post was matched to, and where each author stands. Ids and
 * handles tide holds nothing on are left out, never refused. More than 50 of either is `InvalidRequest`. A session or
 * a device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class OverlayApi extends HttpApiGroup.make("overlay").add(
  HttpApiEndpoint.get("read", "/overlay", {
    query: { postIds: Schema.optionalKey(Schema.String), handles: Schema.optionalKey(Schema.String) },
    success: OverlayAnswer,
    error: [Forbidden, InvalidRequest]
  })
).middleware(Authentication) {}

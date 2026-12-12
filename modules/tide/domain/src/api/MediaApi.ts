/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import { Authentication } from "../Auth.ts"
import { Forbidden, NotFound } from "../Errors.ts"
import { MediaId } from "../Ids.ts"
import { MediaLink } from "../media/StoredMedia.ts"

/**
 * A stored image's short-lived download link (five minutes), for its owner only: a browser's session or a device with
 * `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class MediaApi extends HttpApiGroup.make("media").add(
  HttpApiEndpoint.get("link", "/media/:id", {
    params: { id: MediaId },
    success: MediaLink,
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}

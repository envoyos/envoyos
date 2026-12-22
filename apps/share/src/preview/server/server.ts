/**
 * The share host served in the page: both API groups over the world, their middleware and the part sink.
 * @stability unstable
 * @since 0.0.1
 */
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"

import { ShareApi } from "./api.ts"
import { links } from "./links.ts"
import { security } from "./security.ts"
import { parts, storage } from "./storage.ts"

/**
 * The server layer `Transport.layer` serves.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const server = Layer.mergeAll(
  HttpApiBuilder.layer(ShareApi).pipe(Layer.provide(Layer.mergeAll(links, storage)), Layer.provide(security)),
  parts
)

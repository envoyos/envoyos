/**
 * Browser sign-in endpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Unauthorized } from "@envoyos/identity/Contract"
import { Effect, Layer } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { brandAssets } from "./BrandAssets.ts"
import { navigation } from "./BrowserSession.ts"
import { publicProfile } from "./PublicProfile.ts"

/**
 * Mounts session redirects and public installation resources.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const identityRoutes = (config: ServerConfig) => {
  const navigate = navigation(config).pipe(Effect.catch((e) =>
    e instanceof Unauthorized ?
      Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag: "Unauthorized" }, { status: 401 })) :
      Effect.die(e)
  ))

  return Layer.mergeAll(
    publicProfile(config),
    brandAssets(config),
    ...["/login", "/callback", "/auth/authorize", "/:app/login", "/:app/callback", "/system/session"].map((path) =>
      HttpRouter.add("GET", path as `/${string}`, navigate)
    )
  )
}

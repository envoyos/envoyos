/**
 * Browser sign-in endpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Layer } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { answer } from "../../platform/http/Failure.ts"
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
  const navigate = navigation(config).pipe(answer)

  return Layer.mergeAll(
    publicProfile(config),
    brandAssets(config),
    // Passkeys belong to the Home host. Naming Console here lets it confirm the owner with one on its own page.
    HttpRouter.add(
      "GET",
      "/.well-known/webauthn",
      HttpServerResponse.jsonUnsafe({ origins: [config.branding.origins.console] })
    ),
    ...["/login", "/callback", "/auth/authorize", "/:app/login", "/:app/callback", "/system/session"].map((path) =>
      HttpRouter.add("GET", path as `/${string}`, navigate)
    )
  )
}

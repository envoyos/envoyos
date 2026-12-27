/**
 * The preview server: Home's API, every group served from the world, behind the panel-driven session middleware.
 * @stability unstable
 * @since 0.0.1
 */
import { Layer } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { HomeApi } from "../api.ts"
import { desktop } from "./dashboard.ts"
import { identity } from "./identity.ts"
import { intelligenceRoutes } from "./intelligence.ts"
import { intentRoutes } from "./intents.ts"
import { notificationRoutes } from "./notifications.ts"
import { security } from "./security.ts"
import { setupRoutes } from "./setup.ts"
import { shellRoutes } from "./shell.ts"

/**
 * The server for a page on `origin`. Passkey assertions must name that origin.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const server = (origin: string) =>
  HttpApiBuilder.layer(HomeApi).pipe(
    Layer.provide([
      ...identity(origin),
      ...desktop,
      intelligenceRoutes,
      ...intentRoutes,
      ...notificationRoutes,
      ...shellRoutes,
      setupRoutes
    ]),
    Layer.provide(security)
  )

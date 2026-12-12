import { identity, system } from "@envoyos/api/Api"
import { Layer } from "effect"
import { HttpApi, HttpApiBuilder, HttpApiMiddleware, HttpApiScalar, OpenApi } from "effect/http-api"

import type { ServerConfig } from "../config/ServerConfig.ts"
import { fixtureRoutes } from "../modules/fixtures/http.ts"
import { reads } from "../modules/fixtures/Reads.ts"
import { commands } from "../modules/identity/Commands.ts"
import { ownerRoutes } from "../modules/system/http.ts"

/**
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const apiRoutes = (config: ServerConfig) => {
  const { apps, revision } = config
  const fixtures = fixtureRoutes(apps, revision)

  const api = HttpApi.make("envoyos").add(system, identity, ...fixtures.map(({ group }) => group)).annotateMerge(
    OpenApi.annotations({
      title: "EnvoyOS API",
      version: "0.0.1",
      description:
        "Use the application prefix on the central API host. Local fixture items persist in the development database."
    })
  )

  return Layer.mergeAll(
    HttpApiBuilder.layer(api, { openapiPath: "/openapi.json" }).pipe(
      Layer.provide([ownerRoutes(config), commands(config), ...fixtures.map(({ layer }) => layer)]),
      Layer.provide(HttpApiMiddleware.layerProblemDetails())
    ),
    ...apps.map((a) => reads(a.id)),
    HttpApiScalar.layer(api, { path: "/docs", scalar: { withDefaultFonts: false, agent: { disabled: true } } })
  )
}

import { system } from "@envoyos/api/Api"
import type { Application } from "@envoyos/protocol/Application"
import { Layer } from "effect"
import { HttpApi, HttpApiBuilder, HttpApiMiddleware, HttpApiScalar, OpenApi } from "effect/http-api"

import { fixtureRoutes } from "../modules/fixtures/http.ts"
import { ownerRoutes } from "../modules/system/http.ts"

/**
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const apiRoutes = (apps: ReadonlyArray<Application>, revision: string) => {
  const fixtures = fixtureRoutes(apps, revision)

  const api = HttpApi.make("envoyos").add(system, ...fixtures.map(({ group }) => group)).annotateMerge(
    OpenApi.annotations({
      title: "EnvoyOS API",
      version: "0.0.1",
      description:
        "Use the application prefix on the central API host. Local fixture items persist in the development database."
    })
  )

  return Layer.mergeAll(
    HttpApiBuilder.layer(api, { openapiPath: "/openapi.json" }).pipe(
      Layer.provide([ownerRoutes, ...fixtures.map(({ layer }) => layer)]),
      Layer.provide(HttpApiMiddleware.layerProblemDetails())
    ),
    HttpApiScalar.layer(api, { path: "/docs", scalar: { withDefaultFonts: false, agent: { disabled: true } } })
  )
}

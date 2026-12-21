/**
 * Installation and application discovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { system } from "@envoyos/api/Api"
import { listActive, visible } from "@envoyos/applications/Registry"
import { platformVersion } from "@envoyos/protocol/Version"
import { Missing } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { transact } from "../../platform/http/Call.ts"

const catalog = transact([], (call) =>
  Effect.map(listActive(call), (rows) =>
    rows.map((row) => ({
      id: row.slug,
      host: new URL(row.origin).host,
      name: visible(row).name,
      proxy: false,
      ...(row.release.manifest.icon ? { icon: row.release.manifest.icon } : {}),
      commands: [],
      capabilities: row.grants
    })))).pipe(
    // The catalog endpoint declares no failure. Ingress reports a failed read once and answers 503.
    Effect.orDie
  )

/**
 * Status and application discovery for the owner. `OwnerSession` admits the request.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const ownerRoutes = (config: ServerConfig) =>
  HttpApiBuilder.group(HttpApi.make("workspace").add(system), "system", (handlers) =>
    handlers.handleAll({
      status: () =>
        Effect.succeed({
          version: platformVersion,
          revision: config.revision,
          ready: true,
          capabilities: [
            "identity",
            "sharing",
            "storage",
            "settings",
            "cache",
            "search",
            "workflows",
            "schedules",
            "machines"
          ]
        }),
      applications: () => Effect.map(catalog, (installed) => [...config.apps, ...installed]),
      application: ({ params }) =>
        Effect.flatMap(catalog, (installed) => {
          const found = [...config.apps, ...installed].find((app) => app.id === params.id)

          return found === undefined ? Effect.fail(new Missing()) : Effect.succeed(found)
        })
    }))

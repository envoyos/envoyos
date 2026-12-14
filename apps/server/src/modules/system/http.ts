/**
 * Installation and application discovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { system } from "@envoyos/api/Api"
import { listActive, visible } from "@envoyos/applications/Registry"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { platformVersion } from "@envoyos/protocol/Version"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { randomUUID } from "node:crypto"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { session } from "../identity/BrowserSession.ts"

const failure = (error: unknown) =>
  error instanceof Unauthorized ? error : { _tag: "Unavailable" as const, requestId: randomUUID() }

const catalog = session([], "system", (call) => Effect.gen(function*() {
  const rows = yield* listActive(call)
  return rows.map((row) => ({
    id: row.slug,
    host: new URL(row.origin).host,
    name: visible(row).name,
    proxy: false,
    ...(row.release.manifest.icon ? { icon: row.release.manifest.icon } : {}),
    commands: [],
    capabilities: row.grants
  }))
})).pipe(Effect.mapError(failure))

/**
 * Restricts status and application discovery to a system owner session.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const ownerRoutes = (config: ServerConfig) =>
  HttpApiBuilder.group(HttpApi.make("workspace").add(system), "system", (handlers) => handlers.handleAll({
    status: () =>
      Effect.as(session([], "system", () => Effect.void).pipe(Effect.mapError(failure)), {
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
      Effect.andThen(
        catalog,
        (installed) =>
          Effect.fromNullishOr([...config.apps, ...installed].find((a) => a.id === params.id)).pipe(
            Effect.catch(() => denied)
          )
      )
  }))

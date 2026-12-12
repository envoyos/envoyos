import { system } from "@envoyos/api/Api"
import { Database } from "@envoyos/database/Database"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { appCookie } from "@envoyos/identity/Sessions"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { appSession, context } from "../identity/BrowserSession.ts"

const owner = Effect.gen(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest
  if (request.headers.authorization !== undefined || !request.cookies[appCookie("system")]) return yield* denied
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const { actor } = yield* appSession(yield* context(tx, request, []), request, "system")
    if (actor.kind !== "owner") return yield* denied
  })).pipe(Effect.catch((e) => e instanceof Unauthorized ? denied : Effect.die(e)))
})

/** @stability unstable */
export const ownerRoutes = (config: ServerConfig) =>
  HttpApiBuilder.group(HttpApi.make("envoyos").add(system), "system", (handlers) => handlers.handleAll({
    status: () =>
      Effect.as(owner, {
        version: "0.0.1",
        revision: config.revision,
        ready: true,
        capabilities: ["identity", "sharing", "storage", "settings", "cache", "search"]
      }),
    applications: () => Effect.as(owner, config.apps),
    application: ({ params }) =>
      Effect.andThen(
        owner,
        () => Effect.fromNullishOr(config.apps.find((a) => a.id === params.id)).pipe(Effect.catch(() => denied))
      )
  }))

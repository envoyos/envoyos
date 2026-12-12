/**
 * Per-application fixture routes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { exampleGroup } from "@envoyos/api/Api"
import { Database } from "@envoyos/database/Database"
import { Unauthorized } from "@envoyos/identity/Contract"
import type { Application } from "@envoyos/protocol/Application"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { RequestId } from "../../platform/http/RequestId.ts"
import { appSession, context } from "../identity/BrowserSession.ts"
import { Items } from "./Items.ts"
import { fixtureRead } from "./Reads.ts"

/**
 * Builds fixture contracts and layers for enabled applications.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const fixtureRoutes = (apps: ReadonlyArray<Application>, revision: string) => apps.map(({ id, name }) => {
  const group = exampleGroup(id).prefix(`/${id}`)

  const layer = HttpApiBuilder.group(HttpApi.make("envoyos").add(group), id, (handlers) => handlers.handleAll({
    session: Effect.fnUntraced(function*({ request }) {
      const db = yield* Database
      return yield* db.transaction((tx) => Effect.gen(function*() {
        const call = yield* context(tx, request, [id])
        return yield* appSession(call, request, id)
      })).pipe(Effect.catch((e) => e instanceof Unauthorized ? Effect.fail(e) : Effect.die(e)))
    }),
    readItem: () => fixtureRead(id),
    demo: () => fixtureRead(id),
    createItem: Effect.fnUntraced(function*({ headers, payload, request }) {
      const items = yield* Items
      const requestId = yield* RequestId

      return yield* items.create(id, headers["idempotency-key"], payload, request).pipe(
        Effect.mapError((error) => error._tag === "Unavailable" ? { _tag: "Unavailable" as const, requestId } : error)
      )
    }),
    example: () => Effect.succeed({ id, name, revision }),
    echo: ({ payload }) => Effect.succeed({ id, message: payload.message })
  }))

  return { group, layer }
})

/**
 * Per-application fixture routes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { exampleGroup, sessionGroup } from "@envoyos/api/Api"
import { CurrentActor } from "@envoyos/api/Security"
import { Database } from "@envoyos/database/Database"
import type { Application } from "@envoyos/protocol/Application"
import { Conflict, Unauthorized, Unavailable } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { RequestId } from "../../platform/http/RequestId.ts"
import { appSession, context } from "../identity/BrowserSession.ts"
import { Items } from "./Items.ts"
import { fixtureRead } from "./Reads.ts"

const readSession = (id: string) => Effect.fnUntraced(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest
  const db = yield* Database
  return yield* db.transaction((tx) => Effect.gen(function*() {
    const call = yield* context(tx, request, [id])
    return yield* appSession(call, request, id)
  })).pipe(Effect.catch((e) => e instanceof Unauthorized ? Effect.fail(e) : Effect.die(e)))
})

/**
 * Mount the shared session endpoint for independent products.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export function productSession(id: string) {
  const group = sessionGroup(id).prefix(`/${id}`)
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    id,
    (handlers) =>
      handlers.handle(
        "session",
        () => Effect.map(CurrentActor, ({ id, kind, fresh, csrf }) => ({ actor: { id, kind, fresh }, csrf }))
      )
  )

  return { group, layer }
}

/**
 * Builds fixture contracts and layers for enabled applications.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const fixtureRoutes = (apps: ReadonlyArray<Application>, revision: string) => apps.map(({ id, name }) => {
  const group = exampleGroup(id).prefix(`/${id}`)

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (handlers) => handlers.handleAll({
    session: readSession(id),
    readItem: () => fixtureRead(id),
    demo: () => fixtureRead(id),
    createItem: Effect.fnUntraced(function*({ headers, payload, request }) {
      const items = yield* Items
      const requestId = yield* RequestId

      return yield* items.create(id, headers["idempotency-key"], payload, request).pipe(
        Effect.mapError((error) => {
          switch (error._tag) {
            case "Unauthorized":
              return new Unauthorized()
            case "Conflict":
              return new Conflict()
            case "Unavailable":
              return new Unavailable({ requestId })
          }
        })
      )
    }),
    example: () => Effect.succeed({ id, name, revision }),
    echo: ({ payload }) => Effect.succeed({ id, message: payload.message })
  }))

  return { group, layer }
})

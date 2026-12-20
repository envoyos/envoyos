/**
 * Per-application fixture routes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sessionGroup } from "@envoyos/api/Api"
import { CurrentActor } from "@envoyos/api/Security"
import { exampleGroup } from "@envoyos/fixture-contract/Contract"
import type { Application } from "@envoyos/protocol/Application"
import { Conflict, Forbidden, Invalid, Missing, Unauthorized, Unavailable } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { RequestId } from "../../platform/http/RequestId.ts"
import { Items } from "./Items.ts"
import { fixtureRead } from "./Reads.ts"

const currentSession = () =>
  Effect.map(CurrentActor, ({ id, kind, fresh, csrf }) => ({ actor: { id, kind, fresh }, csrf }))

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
    (handlers) => handlers.handle("session", currentSession)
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
    session: currentSession,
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
            case "Forbidden":
              return new Forbidden()
            case "Missing":
              return new Missing()
            case "Invalid":
              return new Invalid()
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

import { exampleGroup } from "@envoyos/api/Api"
import type { Application } from "@envoyos/protocol/Application"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { RequestId } from "../../platform/http/RequestId.ts"
import { Items } from "./Items.ts"

/** @stability unstable */
export const fixtureRoutes = (apps: ReadonlyArray<Application>, revision: string) => apps.map(({ id, name }) => {
  const group = exampleGroup(id).prefix(`/${id}`)

  const layer = HttpApiBuilder.group(HttpApi.make("envoyos").add(group), id, (handlers) => handlers.handleAll({
    createItem: Effect.fnUntraced(function*({ headers, payload }) {
      const items = yield* Items
      const requestId = yield* RequestId

      return yield* items.create(id, headers["idempotency-key"], payload).pipe(
        Effect.mapError((error) => error._tag === "Unavailable" ? { _tag: "Unavailable" as const, requestId } : error)
      )
    }),
    example: () => Effect.succeed({ id, name, revision }),
    echo: ({ payload }) => Effect.succeed({ id, message: payload.message })
  }))

  return { group, layer }
})

import { exampleGroup } from "@envoyos/api/Api"
import type { Application } from "@envoyos/protocol/Application"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

/** @stability unstable */
export const fixtureRoutes = (apps: ReadonlyArray<Application>, revision: string) => apps.map(({ id, name }) => {
  const group = exampleGroup(id).prefix(`/${id}`)
  const layer = HttpApiBuilder.group(HttpApi.make("envoyos").add(group), id, (handlers) => handlers.handleAll({
    example: () => Effect.succeed({ id, name, revision }),
    echo: ({ payload }) => Effect.succeed({ id, message: payload.message })
  }))
  return { group, layer }
})

/**
 * The shell groups, served from the world: the owner's search and the operations the palette runs. Only the owner
 * reads them, as in Core.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Forbidden, Unauthorized } from "@envoyos/sdk/Errors"
import { RunId } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { runOperation } from "../actions/activity.ts"
import { HomeApi } from "../api.ts"
import type { World } from "../world/World.ts"
import { currentSession } from "./security.ts"

const world = Store.read<World>()

const owner = Effect.gen(function*() {
  const session = yield* currentSession
  if (session === "signedOut") return yield* new Unauthorized()
  if (session === "guest") return yield* new Forbidden()
})

const search = HttpApiBuilder.group(HomeApi, "workspaceSearch", (handlers) =>
  handlers.handle(
    "find",
    Effect.fnUntraced(function*({ payload }) {
      yield* owner
      const words = payload.query.toLowerCase().split(/\s+/).filter(Boolean)
      const found = (yield* world).shell.records.filter((record) =>
        words.every((word) => (record.title + " " + record.snippet).toLowerCase().includes(word))
      )

      return {
        items: found.slice(0, payload.limit ?? 20).map(({ app, kind, id, title, snippet, link }) => ({
          app,
          kind,
          id,
          title,
          snippet,
          link
        })),
        count: found.length
      }
    })
  ))

const operations = HttpApiBuilder.group(HomeApi, "operations", (handlers) =>
  handlers.handleAll({
    list: Effect.fnUntraced(function*() {
      yield* owner
      return (yield* world).shell.operations
    }),
    run: Effect.fnUntraced(function*({ payload }) {
      yield* owner
      yield* Store.act(runOperation, payload.app, payload.name)

      return { run: RunId.make("00000000-0000-4000-8000-000000000503"), status: "succeeded" as const }
    })
  }))

/**
 * The shell groups.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const shellRoutes = [search, operations] as const

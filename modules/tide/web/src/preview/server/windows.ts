// The mock API's reply windows: those the world holds open, whose reply is still open, soonest to close first.
import { TideApi } from "@envoyos/tide-domain/Api"
import { OpenWindow } from "@envoyos/tide-domain/windows/Window"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { isOpen } from "../world/growth.ts"
import { requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

export const WindowsGroupLive = HttpApiBuilder.group(
  TideApi,
  "windows",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      list: ({ query }) =>
        Effect.gen(function*() {
          const world = preview.world
          if (query.account !== undefined) yield* requireAccount(world, query.account)
          const now = Date.now()
          return world.growth.windows
            .filter((window) =>
              (query.account === undefined || window.accountId === query.account) && window.expiresAt > now &&
              world.suggestions.some(({ suggestion }) => suggestion.id === window.suggestionId && isOpen(suggestion))
            )
            .toSorted((a, b) => a.closesAt - b.closesAt)
            .map((window) =>
              new OpenWindow({
                accountId: window.accountId,
                post: window.post,
                suggestionId: window.suggestionId,
                seenAt: DateTime.makeUnsafe(window.seenAt),
                pingedAt: DateTime.makeUnsafe(window.seenAt),
                closesAt: DateTime.makeUnsafe(window.closesAt),
                expiresAt: DateTime.makeUnsafe(window.expiresAt)
              })
            )
        })
    })
  })
)

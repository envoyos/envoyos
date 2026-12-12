import { TideApi } from "@envoyos/tide-domain/Api"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import { captureHealthOf } from "../world/security.ts"
import { Preview } from "./Preview.ts"

const CyclesHandlers = HttpApiBuilder.group(
  TideApi,
  "cycles",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handle("list", ({ query }) => Effect.sync(() => preview.world.cycles.slice(0, query.limit ?? 20)))
  })
)

const CapturesHandlers = HttpApiBuilder.group(
  TideApi,
  "captures",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers
      .handle("health", () => Effect.sync(() => captureHealthOf(preview.world)))
      // Preview has no stored captures to rebuild from.
      .handle("rebuilds", () => Effect.succeed([]))
  })
)

export const SecurityGroupsLive = Layer.mergeAll(CyclesHandlers, CapturesHandlers)

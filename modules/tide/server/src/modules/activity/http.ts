import type { ActivityKind } from "@envoyos/tide-domain/activity/Activity"
import { TideApi } from "@envoyos/tide-domain/Api"
import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { ActivityLog } from "./ActivityLog.ts"

const KINDS: ReadonlyArray<string> = ["action", "read", "click", "search", "video"]

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ActivityHandlers = HttpApiBuilder.group(
  TideApi,
  "activity",
  Effect.fn(function*(handlers) {
    const activity = yield* ActivityLog

    return handlers.handleAll({
      timeline: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        const kinds = query.kinds?.split(",").map((kind) => kind.trim()).filter((kind) => kind !== "")
        if (kinds?.some((kind) => !KINDS.includes(kind))) {
          return yield* new InvalidRequest({ field: "kinds", problem: "invalid" })
        }
        return yield* activity.timeline(user.id, { ...query, kinds: kinds as Array<ActivityKind> | undefined })
      }),
      sessions: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* activity.sessions(user.id, query)
      }),
      reading: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* activity.reading(user.id, query)
      }),
      links: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* activity.links(user.id, query)
      }),
      searches: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* activity.searches(user.id, query)
      }),
      videos: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* activity.videos(user.id, query)
      })
    })
  })
)

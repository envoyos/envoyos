import { TideApi } from "@envoyos/tide-domain/Api"
import { heartbeatInterval, LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { HttpServerRequest } from "effect/http"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Stream from "effect/Stream"
import { requireSession } from "../auth/Authentication.ts"
import { TideAccess } from "../auth/TideAccess.ts"
import { LiveEvents } from "./LiveEvents.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const EventsHandlers = HttpApiBuilder.group(
  TideApi,
  "events",
  Effect.fn(function*(handlers) {
    const access = yield* TideAccess
    const live = yield* LiveEvents

    return handlers.handleAll({
      watch: Effect.fn(function*() {
        const { user } = yield* requireSession
        const request = yield* HttpServerRequest.HttpServerRequest
        const active = Effect.isSuccess(access.owner(request))
        const heartbeats = Stream.tick(heartbeatInterval).pipe(
          Stream.mapEffect(() => Effect.map(DateTime.now, (at) => LiveEvent.cases.Heartbeat.make({ at })))
        )
        // Subscribed when the stream opens, and given up when the browser goes away.
        return Stream.unwrap(
          Effect.map(
            live.subscribe(user.id),
            (events) => Stream.merge(heartbeats, events).pipe(Stream.takeWhileEffect(() => active))
          )
        )
      })
    })
  })
)

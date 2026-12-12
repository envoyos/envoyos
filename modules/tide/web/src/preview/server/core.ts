import { TideApi } from "@envoyos/tide-domain/Api"
import { SignedIn } from "@envoyos/tide-domain/api/AuthApi"
import { ServerVersion } from "@envoyos/tide-domain/api/SystemApi"
import { Authentication, CurrentUser, SESSION_SCOPES } from "@envoyos/tide-domain/Auth"
import { ContractCheck, ContractVersion, DefectReporting, MalformedIds } from "@envoyos/tide-domain/Contract"
import { ClientOutdated, Unauthenticated } from "@envoyos/tide-domain/Errors"
import { heartbeatInterval, LiveEvent } from "@envoyos/tide-domain/events/LiveEvent"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import * as Queue from "effect/Queue"
import * as Stream from "effect/Stream"
import { Preview } from "./Preview.ts"

const via = { _tag: "Session" as const, fresh: true }

export const MiddlewareLive = Layer.mergeAll(
  Layer.effect(
    ContractCheck,
    Effect.gen(function*() {
      const preview = yield* Preview
      return ContractCheck.of((httpEffect) =>
        preview.settings.live === "outdated" ?
          Effect.fail(new ClientOutdated({ serverVersion: ContractVersion + 1 })) :
          httpEffect
      )
    })
  ),
  Layer.succeed(DefectReporting, (httpEffect) => httpEffect),
  Layer.succeed(MalformedIds, (httpEffect) => httpEffect),
  Layer.effect(
    Authentication,
    Effect.gen(function*() {
      const preview = yield* Preview
      const signedIn = <A, E, R>(httpEffect: Effect.Effect<A, E, R>) =>
        preview.settings.live === "signedOut" ?
          Effect.fail(new Unauthenticated()) :
          Effect.provideService(httpEffect, CurrentUser, { id: preview.world.user.id, scopes: SESSION_SCOPES, via })
      return Authentication.of({ session: signedIn, device: signedIn })
    })
  )
)

export const SystemHandlers = HttpApiBuilder.group(
  TideApi,
  "system",
  (handlers) =>
    handlers.handle("version", () =>
      Effect.map(
        DateTime.now,
        (serverTime) => new ServerVersion({ version: "preview", contract: ContractVersion, serverTime })
      ))
)

export const SessionHandlers = HttpApiBuilder.group(
  TideApi,
  "session",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      current: () =>
        Effect.sync(() => new SignedIn({ user: preview.world.user, scopes: SESSION_SCOPES, via: "session" }))
    })
  })
)

export const EventsHandlers = HttpApiBuilder.group(
  TideApi,
  "events",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      // The store's events and a heartbeat, until the panel bounces the stream (the app reconnects and reads again)
      // or drops it for good.
      watch: () =>
        Effect.sync(() => {
          const events = Stream.callback<LiveEvent>((queue) =>
            Effect.acquireRelease(
              Effect.sync(() => {
                if (preview.settings.live === "dropped") {
                  Queue.endUnsafe(queue)
                  return undefined
                }
                return preview.onLive((event) => {
                  if (event === "bounce") Queue.endUnsafe(queue)
                  else Queue.offerUnsafe(queue, event)
                })
              }),
              (unsubscribe) => Effect.sync(() => unsubscribe?.())
            )
          )
          const heartbeats = Stream.tick(heartbeatInterval).pipe(
            Stream.mapEffect(() => Effect.map(DateTime.now, (at) => LiveEvent.cases.Heartbeat.make({ at })))
          )
          return Stream.merge(events, heartbeats, { haltStrategy: "left" })
        })
    })
  })
)

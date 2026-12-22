/**
 * Authorized fixture reads and guest sandbox access.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { CurrentActor } from "@envoyos/identity/Contract"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import { eq } from "drizzle-orm"
import { Effect, Layer, Option, Schedule, Schema, Stream } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { passthrough, respond } from "../../platform/http/Failure.ts"
import { context } from "../../platform/http/Request.ts"
import { RequestId } from "../../platform/http/RequestId.ts"
import { appSession } from "../identity/BrowserSession.ts"
import { authority } from "./Authority.ts"
import { demoRecords } from "./Demo.ts"
import { alphaItems, betaItems } from "./Schema.ts"

const isUuid = Schema.is(Uuid)

/**
 * Resolves a record or demo operation in the current application.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const fixtureRead = (app: string) => {
  const table = app === "alpha" ? alphaItems : app === "beta" ? betaItems : undefined
  return Effect.gen(function*() {
    const db = yield* Database
    const request = yield* HttpServerRequest.HttpServerRequest
    const [, , resource, id, stream] = request.url.split("?")[0].split("/")
    if (!table) return yield* respond(new Missing(), yield* RequestId)

    const load = db.transaction((tx) => Effect.gen(function*() {
      if (resource === "demo") {
        const inRequest = yield* context(tx, request, [app])
        const { actor } = yield* inRequest(appSession(request, app))
        const body = request.method === "POST"
          ? yield* request.json.pipe(Effect.catch(() => Effect.fail(new Invalid())))
          : {}
        const input = yield* Schema.decodeUnknownEffect(Schema.Struct({ message: Schema.optionalKey(Schema.String) }), {
          onExcessProperty: "error"
        })(body).pipe(Effect.catch(() => Effect.fail(new Invalid())))
        return yield* inRequest(demoRecords({ ...input, app }).pipe(Effect.provideService(CurrentActor, actor)))
      }

      if (!isUuid(id)) return yield* new Missing()
      yield* authority(tx, request, app, "read", id)
      const [row] = yield* tx.select({ id: table.id, message: table.message }).from(table).where(eq(table.id, id)).for(
        "share"
      )
      if (!row) return yield* new Missing()
      return row
    })).pipe(
      // Every other failure dies, so Ingress reports it once and answers 503.
      Effect.catch((error) => {
        const declared = passthrough(error)

        return declared === undefined ? Effect.die(error) : Effect.fail(declared)
      })
    )

    const result = yield* Effect.result(load)
    if (result._tag === "Failure") return yield* respond(result.failure, yield* RequestId)
    if (stream !== "stream" && id !== "stream") return HttpServerResponse.jsonUnsafe(result.success)

    // The stream ends once the reader loses access.
    const updates = Stream.fromEffectSchedule(Effect.option(load), Schedule.spaced("1 second")).pipe(
      Stream.takeWhile(Option.isSome),
      Stream.map(({ value }) => "data: " + JSON.stringify(value) + "\n\n"),
      Stream.encodeText
    )
    return HttpServerResponse.stream(updates, { headers: { "content-type": "text/event-stream" } })
  })
}

/**
 * Mounts the read and stream routes for one fixture.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const reads = (app: string) => {
  const read = fixtureRead(app)

  return Layer.mergeAll(
    HttpRouter.add("GET", `/${app}/items/:id/stream`, read),
    HttpRouter.add("POST", `/${app}/demo`, read),
    HttpRouter.add("GET", `/${app}/demo/stream`, read)
  )
}

/**
 * Authorized fixture reads and guest sandbox access.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { uuid } from "@envoyos/api/Contract"
import { Database } from "@envoyos/database/Database"
import { access } from "@envoyos/identity/access/index"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { eq } from "drizzle-orm"
import { Effect, Layer, Schedule, Schema, Stream } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import { appSession, context } from "../identity/BrowserSession.ts"
import { authority } from "./Authority.ts"
import { alphaItems, betaItems } from "./Schema.ts"

const isUuid = Schema.is(uuid)
const reject = HttpServerResponse.jsonUnsafe({ _tag: "Unauthorized" }, { status: 401 })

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
    if (!table) return reject

    const load = db.transaction((tx) => Effect.gen(function*() {
      if (resource === "demo") {
        const call = yield* context(tx, request, [app])
        const { actor } = yield* appSession(call, request, app)
        const body = request.method === "POST" ? yield* request.json.pipe(Effect.catch(() => denied)) : {}
        const input = yield* Schema.decodeUnknownEffect(Schema.Struct({ message: Schema.optionalKey(Schema.String) }), {
          onExcessProperty: "error"
        })(body).pipe(Effect.catch(() => denied))
        return yield* access({ ...call, actor }, "demo", { ...input, app })
      }

      if (!isUuid(id)) return yield* denied
      yield* authority(tx, request, app, "read", id)
      const [row] = yield* tx.select({ id: table.id, message: table.message }).from(table).where(eq(table.id, id)).for(
        "share"
      )
      if (!row) return yield* denied
      return row
    })).pipe(Effect.catch((error) => error instanceof Unauthorized ? Effect.succeed(undefined) : Effect.die(error)))

    const result = yield* load
    if (!result) return reject
    if (stream !== "stream" && id !== "stream") return HttpServerResponse.jsonUnsafe(result)

    const updates = Stream.fromEffectSchedule(load, Schedule.spaced("1 second")).pipe(
      Stream.takeWhile((value) => value !== undefined),
      Stream.map((value) => "data: " + JSON.stringify(value) + "\n\n"),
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

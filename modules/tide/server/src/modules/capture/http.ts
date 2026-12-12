import { TideApi } from "@envoyos/tide-domain/Api"
import { Forbidden } from "@envoyos/tide-domain/Errors"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireScope } from "../auth/Authentication.ts"
import { Captures } from "./Captures.ts"
import { Rebuilds } from "./Rebuilds.ts"

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const IngestHandlers = HttpApiBuilder.group(
  TideApi,
  "ingest",
  Effect.fn(function*(handlers) {
    const captures = yield* Captures

    return handlers.handleAll({
      upload: Effect.fn(function*({ payload }) {
        const user = yield* requireScope("ingest")
        // Only a device uploads: `ingest` is never a browser's.
        if (user.via._tag !== "Device") return yield* new Forbidden({ reason: "missingScope" })
        return yield* captures.receive(user.id, user.via.device, payload)
      })
    })
  })
)

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const CapturesHandlers = HttpApiBuilder.group(
  TideApi,
  "captures",
  Effect.fn(function*(handlers) {
    const captures = yield* Captures
    const rebuilds = yield* Rebuilds

    return handlers.handleAll({
      health: Effect.fn(function*() {
        const user = yield* requireScope("read")
        return yield* captures.health(user.id)
      }),
      rebuilds: Effect.fn(function*() {
        const user = yield* requireScope("read")
        return yield* rebuilds.list(user.id)
      })
    })
  })
)

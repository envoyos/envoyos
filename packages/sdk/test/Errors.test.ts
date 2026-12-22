/**
 * How SDK errors decode.
 */
import { assert, describe, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup } from "effect/http-api"

import * as Errors from "../src/Errors.ts"

const statuses = [
  [Errors.Invalid, 400],
  [Errors.Unauthorized, 401],
  [Errors.Budget, 402],
  [Errors.Forbidden, 403],
  [Errors.FreshSignInRequired, 403],
  [Errors.Reauthorize, 403],
  [Errors.Missing, 404],
  [Errors.Conflict, 409],
  [Errors.UploadRejected, 409],
  [Errors.StaleRelease, 409],
  [Errors.PayloadTooLarge, 413],
  [Errors.QuotaExceeded, 413],
  [Errors.RateLimited, 429],
  [Errors.Malformed, 502],
  [Errors.Unavailable, 503]
] as const

describe("Errors", () => {
  it.each(statuses.map(([error, status]) => ({ name: error.identifier, error, status })))(
    "answers $name with its own HTTP status",
    ({ error, status }) => {
      const schema: Schema.Top = error
      const endpoint = HttpApiEndpoint.get("read", "/", { error: schema })
      const declared: Array<number> = []

      HttpApi.reflect(HttpApi.make("errors").add(HttpApiGroup.make("errors").add(endpoint)), {
        onGroup: () => {},
        onEndpoint: ({ errors }) => declared.push(...errors.keys())
      })

      assert.deepStrictEqual(declared, [status])
    }
  )

  it.effect("decodes Unavailable with and without a request ID", () =>
    Effect.gen(function*() {
      const decode = Schema.decodeUnknownEffect(Errors.Unavailable)

      const bare = yield* decode({ _tag: "Unavailable" })
      const traced = yield* decode({ _tag: "Unavailable", requestId: "r" })

      assert.instanceOf(bare, Errors.Unavailable)
      assert.isUndefined(bare.requestId)
      assert.instanceOf(traced, Errors.Unavailable)
      assert.strictEqual(traced.requestId, "r")
    }))
})

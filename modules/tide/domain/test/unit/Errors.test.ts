import { assert, describe, it } from "@effect/vitest"
import {
  ClientOutdated,
  Conflict,
  Forbidden,
  Internal,
  InvalidRequest,
  NotFound,
  RateLimited,
  Unauthenticated,
  Unavailable
} from "@envoyos/tide-domain/Errors"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as OpenApi from "effect/http-api/OpenApi"

describe("Errors", () => {
  it("each error answers with its HTTP status", () => {
    const api = HttpApi.make("errors").add(
      HttpApiGroup.make("all").add(
        HttpApiEndpoint.get("fail", "/fail", {
          error: [
            InvalidRequest,
            Unauthenticated,
            Forbidden,
            NotFound,
            Conflict,
            ClientOutdated,
            RateLimited,
            Internal,
            Unavailable
          ]
        })
      )
    )

    const responses = OpenApi.fromApi(api).paths["/fail"]?.get?.responses ?? {}

    assert.deepStrictEqual(
      Object.keys(responses).filter((status) => status !== "204").sort(),
      ["400", "401", "403", "404", "409", "426", "429", "500", "503"]
    )
  })
})

import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { HttpBody } from "effect/http"

import { domain } from "../fixtures/Applications.ts"
import { http } from "../setup/Http.ts"

const headers = { host: "api." + domain }

it.effect("exposes only enabled fixtures in the live routes and reference", () => Effect.gen(function*() {
  const client = yield* http("beta")
  const example = yield* client.get("/alpha/example", { headers })

  assert.deepStrictEqual(yield* example.json, { id: "alpha", name: "Alpha", revision: "test-release" })
  assert.strictEqual((yield* client.get("/beta/example", { headers })).status, 404)

  const reference = yield* client.get("/openapi.json", { headers })
  const spec = yield* reference.text
  assert.include(spec, "\"/alpha/example\"")
  assert.notInclude(spec, "\"/beta/example\"")
}))

it.effect("denies owner discovery even if a caller presents an arbitrary credential", () => Effect.gen(function*() {
  const client = yield* http()
  const result = yield* client.get("/system/applications", {
    headers: { ...headers, authorization: "Bearer untrusted" }
  })

  assert.strictEqual(result.status, 401)
  assert.deepStrictEqual(yield* result.json, { _tag: "Unauthorized" })
}))

it.effect("accepts bounded messages without reflecting invalid payloads in errors", () => Effect.gen(function*() {
  const client = yield* http()
  const post = (message: string) => client.post("/alpha/example", { headers, body: HttpBody.jsonUnsafe({ message }) })
  const message = "x".repeat(256)
  assert.deepStrictEqual(yield* (yield* post(message)).json, { id: "alpha", message })

  const rejected = yield* post(message + "private")
  assert.strictEqual(rejected.status, 400)
  assert.notInclude(yield* rejected.text, "private")
}))

import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { HttpBody, HttpClientRequest } from "effect/http"

import { alpha, beta, domain } from "../fixtures/Applications.ts"
import { http } from "../setup/Http.ts"

const api = "api." + domain
const origin = "https://" + alpha.host

it.effect("allows each browser origin only on its own prefix and proxies only opted-in hosts", () =>
  Effect.gen(function*() {
    const client = yield* http()
    const send = (host: string, origin: string, path: string, method: "OPTIONS" | "GET" = "GET") =>
      client.execute(HttpClientRequest.make(method)(path, { headers: { host, origin } }))

    const approved = yield* send(api, origin, "/alpha/example", "OPTIONS")
    assert.strictEqual(approved.status, 204)
    assert.strictEqual(approved.headers["access-control-allow-origin"], origin)

    const denied = yield* send(api, origin, "/beta/example")
    assert.strictEqual(denied.status, 403)
    assert.isUndefined(denied.headers["access-control-allow-origin"])

    assert.strictEqual((yield* send(alpha.host, origin, "/alpha/example")).status, 403)
    assert.strictEqual((yield* send(beta.host, "https://" + beta.host, "/beta/example")).status, 200)
    assert.strictEqual((yield* send("other." + domain, origin, "/alpha/example")).status, 403)
  }))

it.effect("admits a payload at the byte limit and rejects the next byte", () => Effect.gen(function*() {
  const client = yield* http()
  const post = (body: string) =>
    client.post("/alpha/example", { headers: { host: api, origin }, body: HttpBody.text(body, "application/json") })
  const limit = JSON.stringify({ message: "ok" }).padEnd(65536)

  assert.strictEqual((yield* post(limit)).status, 200)
  assert.strictEqual((yield* post(limit + " ")).status, 413)
}))

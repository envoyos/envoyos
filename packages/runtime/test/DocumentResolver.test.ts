/**
 * The document route answers only a fresh query Core signed for this installation, and signs what it returns.
 */
import { assert, describe, it } from "@effect/vitest"
import type { DocumentView } from "@envoyos/sdk/Sharing"
import { Cause, Clock, ConfigProvider, Data, Effect, Layer, Logger } from "effect"
import { HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"
import { createHmac, randomUUID } from "node:crypto"

import { documentResolver } from "../src/DocumentResolver.ts"

class Broken extends Data.TaggedError("Broken") {}

const credential = "c".repeat(43)
const installation = randomUUID()
const key = createHmac("sha256", credential).update("envoyos:proof-key:1").digest("base64url")
const sign = (scope: string, body: string, secret = key) =>
  createHmac("sha256", secret).update(scope + body).digest("base64url")
const view = { revision: "a".repeat(64), title: "Note", content: "Hello" }

// Mount the route on a web handler. The handler runs on its own runtime, so it reads the live clock.
const resolver = Effect.fnUntraced(function*<E>(
  resolve: () => Effect.Effect<typeof DocumentView.Type | undefined, E>
) {
  const failures: Array<Cause.Cause<unknown>> = []
  const capture = Logger.make<unknown, void>(({ cause }) => {
    if (Cause.hasFails(cause)) failures.push(cause)
  })
  const route = documentResolver(resolve).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_ORIGIN: "https://notes.example.org",
      ENVOYOS_INSTALLATION: installation,
      ENVOYOS_CREDENTIAL: credential
    }))),
    Layer.provideMerge(Logger.layer([capture]))
  )
  const api = HttpRouter.toWebHandler(route, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const now = yield* TestClock.withLive(Clock.currentTimeMillis)
  const query = (fields: { readonly at?: number; readonly descriptor?: object; readonly extra?: object } = {}) => ({
    descriptor: {
      format: 1,
      renderer: "document",
      installation,
      resource: "note",
      id: randomUUID(),
      revision: "a".repeat(64),
      actions: ["preview"],
      live: false,
      expiresAt: now + 60000,
      ...fields.descriptor
    },
    at: fields.at ?? now,
    nonce: randomUUID(),
    ...fields.extra
  })
  const post = (raw: string, proof = sign("envoyos:document:1:", raw)) =>
    Effect.promise(() =>
      api.handler(
        new Request("https://notes.example.org/envoyos/document", {
          method: "POST",
          headers: { host: "notes.example.org", "x-envoyos-proof": proof },
          body: raw
        })
      )
    )

  return { failures, now, query, post }
})

describe("documentResolver", () => {
  it.effect("returns the view with the query's nonce, signed with the installation key", () =>
    Effect.gen(function*() {
      const { query, post } = yield* resolver(() => Effect.succeed(view))
      const sent = query()

      const response = yield* post(JSON.stringify(sent))
      const body = yield* Effect.promise(() => response.text())

      assert.strictEqual(response.status, 200)
      assert.deepStrictEqual(JSON.parse(body), { nonce: sent.nonce, view })
      assert.strictEqual(response.headers.get("x-envoyos-proof"), sign("envoyos:view:1:", body))
    }))

  it.effect("accepts a query signed a few seconds away from the local clock", () =>
    Effect.gen(function*() {
      const { now, query, post } = yield* resolver(() => Effect.succeed(view))

      assert.strictEqual((yield* post(JSON.stringify(query({ at: now - 9000 })))).status, 200)
      assert.strictEqual((yield* post(JSON.stringify(query({ at: now + 9000 })))).status, 200)
    }))

  it.effect("refuses a query that is not fresh, signed and bound to this installation", () =>
    Effect.gen(function*() {
      const { now, query, post } = yield* resolver(() => Effect.die("resolved a refused query"))
      const raw = JSON.stringify(query())
      const cases = [
        ["a proof from another key", post(raw, sign("envoyos:document:1:", raw, "other"))],
        ["a proof for another scope", post(raw, sign("envoyos:view:1:", raw))],
        ["a body changed after signing", post(raw + " ", sign("envoyos:document:1:", raw))],
        ["a query older than ten seconds", post(JSON.stringify(query({ at: now - 11000 })))],
        ["a query dated in the future", post(JSON.stringify(query({ at: now + 11000 })))],
        ["an expired descriptor", post(JSON.stringify(query({ descriptor: { expiresAt: now - 1 } })))],
        ["another installation", post(JSON.stringify(query({ descriptor: { installation: randomUUID() } })))],
        ["an undeclared query field", post(JSON.stringify(query({ extra: { owner: "someone" } })))],
        ["an undeclared descriptor field", post(JSON.stringify(query({ descriptor: { owner: "someone" } })))]
      ] as const

      for (const [name, request] of cases) {
        assert.strictEqual((yield* request).status, 404, name)
      }
    }))

  it.effect("reports a failing resolver as unavailable and logs it, not as a missing document", () =>
    Effect.gen(function*() {
      const { failures, query, post } = yield* resolver(() => Effect.fail(new Broken()))

      const response = yield* post(JSON.stringify(query()))

      assert.strictEqual(response.status, 503)
      assert.lengthOf(failures, 1)
      assert.strictEqual(Cause.squash(failures[0]) instanceof Broken, true)
    }))

  it.effect("never returns a view with fields the contract does not declare", () =>
    Effect.gen(function*() {
      const leaked = { ...view, owner: "alice@example.org" }
      const { query, post } = yield* resolver(() => Effect.succeed(leaked))

      const response = yield* post(JSON.stringify(query()))

      assert.strictEqual(response.status, 503)
      assert.notInclude(yield* Effect.promise(() => response.text()), "alice")
    }))
})

/**
 * The resolve route answers only a fresh batch Core signed with this installation's key, and signs what it returns.
 */
import { assert, describe, it } from "@effect/vitest"
import type { Answer } from "@envoyos/sdk/References"
import { Clock, ConfigProvider, Effect, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"
import { createHash, createHmac, randomUUID } from "node:crypto"

import { resolver } from "../src/References.ts"

const credential = "c".repeat(43)
// HMAC-SHA256 of "envoyos:proof-key:1" keyed with the credential. Every deployed app derives this key, so it is
// frozen: a change here needs a new tag on every route.
const key = "PrB3i-xEF1YrAyAy-Dcb5rBsd8IPQPIwMujnRv22ukE"
const sign = (scope: string, body: string, secret = key) =>
  createHmac("sha256", secret).update(scope + body).digest("base64url")

// Mount the route on a web handler. The handler runs on its own runtime, so it reads the live clock.
const route = Effect.fnUntraced(function*(answer: (ids: ReadonlyArray<string>) => ReadonlyArray<unknown>) {
  const layer = resolver((_viewer, references) =>
    Effect.sync(() => answer(references.map((reference) => reference.id)) as ReadonlyArray<Answer | undefined>)
  ).pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_ORIGIN: "https://notes.example.org",
      ENVOYOS_INSTALLATION: randomUUID(),
      ENVOYOS_CREDENTIAL: credential
    })))
  )
  const api = HttpRouter.toWebHandler(layer, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const now = yield* TestClock.withLive(Clock.currentTimeMillis)
  const query = (fields: { readonly at?: number; readonly count?: number; readonly extra?: object } = {}) => ({
    viewer: { kind: "owner", id: randomUUID() },
    references: Array.from({ length: fields.count ?? 2 }, (_, i) => ({ kind: "note", id: "n" + i })),
    at: fields.at ?? now,
    nonce: randomUUID(),
    ...fields.extra
  })
  const post = (raw: string, proof = sign("envoyos:resolve:1:", raw)) =>
    Effect.promise(() =>
      api.handler(
        new Request("https://notes.example.org/envoyos/resolve", {
          method: "POST",
          headers: { host: "notes.example.org", "x-envoyos-proof": proof },
          body: raw
        })
      )
    )

  return { now, query, post }
})

const found = (ids: ReadonlyArray<string>) =>
  ids.map((id) => id === "n0" ? { access: "read", title: "First", path: "/notes/n0" } : undefined)

describe("resolver", () => {
  it.effect("answers every record in order with the query's nonce, signed with the installation key", () =>
    Effect.gen(function*() {
      const { query, post } = yield* route(found)
      const sent = query()

      const response = yield* post(JSON.stringify(sent))
      const body = yield* Effect.promise(() => response.text())

      assert.strictEqual(response.status, 200)
      assert.deepStrictEqual(JSON.parse(body), {
        nonce: sent.nonce,
        items: [
          { kind: "note", id: "n0", found: true, access: "read", title: "First", path: "/notes/n0" },
          { kind: "note", id: "n1", found: false }
        ]
      })
      assert.strictEqual(response.headers.get("x-envoyos-proof"), sign("envoyos:resolved:1:", body))
    }))

  it.effect("refuses a batch that is not fresh, signed for this route and within 50 records", () =>
    Effect.gen(function*() {
      const { now, query, post } = yield* route(() => assert.fail("resolved a refused batch"))
      const raw = JSON.stringify(query())
      const cases = [
        ["a proof from another key", post(raw, sign("envoyos:resolve:1:", raw, "other"))],
        [
          "a proof keyed with the credential digest Core stores",
          post(raw, sign("envoyos:resolve:1:", raw, createHash("sha256").update(credential).digest("base64url")))
        ],
        ["a proof for the document route", post(raw, sign("envoyos:document:1:", raw))],
        ["a body changed after signing", post(raw + " ", sign("envoyos:resolve:1:", raw))],
        ["a batch older than ten seconds", post(JSON.stringify(query({ at: now - 11000 })))],
        ["a batch of 51 records", post(JSON.stringify(query({ count: 51 })))],
        ["an undeclared field", post(JSON.stringify(query({ extra: { caller: "someone" } })))]
      ] as const

      for (const [name, request] of cases) {
        assert.strictEqual((yield* request).status, 404, name)
      }
    }))

  it.effect("never returns an answer with fields the contract does not declare", () =>
    Effect.gen(function*() {
      const { query, post } = yield* route((ids) =>
        ids.map(() => ({ access: "read", title: "Note", owner: "alice@example.org" }))
      )

      const response = yield* post(JSON.stringify(query()))

      assert.strictEqual(response.status, 503)
      assert.notInclude(yield* Effect.promise(() => response.text()), "alice")
    }))

  it.effect("reports an answer for the wrong number of records as unavailable", () =>
    Effect.gen(function*() {
      const { query, post } = yield* route((ids) => found(ids).slice(1))

      assert.strictEqual((yield* post(JSON.stringify(query()))).status, 503)
    }))
})

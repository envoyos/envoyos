import { assert, it } from "@effect/vitest"
import { Cause, Clock, ConfigProvider, Data, Effect, Layer, Logger } from "effect"
import { HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"
import { createHash, createHmac, randomUUID } from "node:crypto"

import { documentResolver } from "../src/DocumentResolver.ts"

class Broken extends Data.TaggedError("Broken") {}

it.effect("reports a failing resolver as unavailable and logs it, not as a missing document", () =>
  Effect.gen(function*() {
    const credential = "c".repeat(43)
    const installation = randomUUID()
    const key = createHash("sha256").update(credential).digest("base64url")
    const failures: Array<Cause.Cause<unknown>> = []
    const capture = Logger.make<unknown, void>(({ cause }) => {
      if (Cause.hasFails(cause)) failures.push(cause)
    })
    const route = documentResolver(() => Effect.fail(new Broken())).pipe(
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
    const raw = JSON.stringify({
      descriptor: {
        format: 1,
        renderer: "document",
        installation,
        resource: "note",
        id: randomUUID(),
        revision: "a".repeat(64),
        actions: ["preview"],
        live: false,
        expiresAt: now + 60000
      },
      at: now,
      nonce: randomUUID()
    })
    const response = yield* Effect.promise(() =>
      api.handler(
        new Request("https://notes.example.org/envoyos/document", {
          method: "POST",
          headers: {
            host: "notes.example.org",
            "x-envoyos-proof": createHmac("sha256", key).update("envoyos:document:1:" + raw).digest("base64url")
          },
          body: raw
        })
      )
    )

    assert.strictEqual(response.status, 503)
    assert.lengthOf(failures, 1)
    assert.strictEqual(Cause.squash(failures[0]) instanceof Broken, true)
  }))

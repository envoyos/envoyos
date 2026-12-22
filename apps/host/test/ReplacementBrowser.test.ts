/**
 * The local recovery browser session and the requests it accepts.
 */
import { NodeHttpClient, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { HttpServerRequest } from "effect/http"
import { TestClock } from "effect/testing"

import { recoverySession } from "../src/ReplacementBrowser.ts"

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerNodeHttp))("ReplacementBrowser", (it) => {
  it.effect("accepts only fresh local recovery requests and requires a kit preview", () =>
    Effect.gen(function*() {
      const host = "127.0.0.1:28443"
      const origin = "http://" + host
      const proof = crypto.randomUUID()
      const { handle } = yield* recoverySession({ manifest: "", key: "" }, origin, proof)
      const submit = (overrides: Record<string, string>) =>
        handle.pipe(
          Effect.provideService(
            HttpServerRequest.HttpServerRequest,
            HttpServerRequest.fromWeb(new Request(origin + "/restore", {
              method: "POST",
              headers: { host, origin, authorization: "Bearer " + proof, ...overrides },
              body: "{}"
            }))
          )
        )

      assert.strictEqual((yield* submit({ origin: "http://example.org" })).status, 403)
      assert.strictEqual((yield* submit({ host: "example.org" })).status, 403)
      assert.strictEqual((yield* submit({ authorization: "" })).status, 403)
      const refusal = yield* submit({})
      assert.strictEqual(refusal.status, 409)
      assert.strictEqual(refusal.headers["cache-control"], "no-store")
      yield* TestClock.adjust("15 minutes")
      assert.strictEqual((yield* submit({})).status, 410)
    }))
})

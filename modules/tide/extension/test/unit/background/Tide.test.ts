import { assert, it } from "@effect/vitest"
import { pairingCodeFrom } from "@envoyos/tide-domain/devices/Pairing"
import { Effect, Layer, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { Tide } from "../../../src/background/Tide.ts"

it.effect("pairing and device requests omit browser cookies while retaining the device token", () =>
  Effect.gen(function*() {
    const tide = yield* Tide
    const serverUrl = "https://api.example.test"
    const anonymous = yield* tide.anonymous(serverUrl)
    const paired = yield* tide.client({ serverUrl, token: "test-device" })
    const requests: Array<Request> = []

    const capture: typeof fetch = (url, init) => {
      requests.push(new Request(url, init))
      return fetch("data:application/json,{}")
    }

    yield* anonymous.pairing.pair({ payload: { code: pairingCodeFrom(new Uint8Array(5)) } }).pipe(
      Effect.provideService(FetchHttpClient.Fetch, capture),
      Effect.exit
    )
    yield* paired.devices.me().pipe(Effect.provideService(FetchHttpClient.Fetch, capture), Effect.exit)

    assert.deepStrictEqual(requests.map((request) => [request.credentials, request.headers.get("authorization")]), [
      ["omit", null],
      ["omit", "Bearer test-device"]
    ])
  }).pipe(Effect.provide(Tide.layer.pipe(Layer.provide(FetchHttpClient.layer)))))

it.effect("reads Ask events with the private cache policy applied by ingress", () =>
  Effect.gen(function*() {
    const client = yield* (yield* Tide).client({ serverUrl: "https://api.example.test", token: "test-device" })
    const event = { type: "RUN_FINISHED", threadId: "thread", runId: "run" } as const
    const response = yield* client.ask.run({
      payload: { threadId: "thread", runId: "run", messages: [], tools: [], context: [] }
    }).pipe(
      Effect.provideService(FetchHttpClient.Fetch, async () =>
        new Response("data: " + JSON.stringify(event) + "\n\n", {
          headers: { "cache-control": "no-store", "content-type": "text/event-stream" }
        }))
    )

    assert.deepStrictEqual(yield* Stream.runCollect(response.body), [event])
  }).pipe(Effect.provide(Tide.layer.pipe(Layer.provide(FetchHttpClient.layer)))))

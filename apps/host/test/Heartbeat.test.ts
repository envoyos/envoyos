/**
 * Tests that the host pings the owner's uptime monitor only while no incident is open, and validates its URL.
 */
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, Layer, Redacted } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

import { heartbeatUrl, sendHeartbeat } from "../src/Heartbeat.ts"

const url = Redacted.make("https://monitor.example/ping/7f3a")
const incident = { key: "disk", summary: "Low", started: 1, latest: 2, count: 1, resolved: null, notified: false }

const monitor = (status: number) => {
  const pings: Array<string> = []
  const client = HttpClient.make((request) => {
    pings.push(request.url)

    return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status })))
  })

  return { pings, layer: Layer.succeed(HttpClient.HttpClient, client) }
}

const configured = (value: string) =>
  heartbeatUrl.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ OS_HEARTBEAT_URL: value }))))

it.effect("pings while healthy and stays silent while an incident is open", () =>
  Effect.gen(function*() {
    const { pings, layer } = monitor(200)

    const healthy = yield* sendHeartbeat(url, [{ ...incident, resolved: 3 }]).pipe(Effect.provide(layer))
    const failing = yield* sendHeartbeat(url, [incident]).pipe(Effect.provide(layer))

    assert.isTrue(healthy)
    assert.isFalse(failing)
    assert.deepStrictEqual(pings, ["https://monitor.example/ping/7f3a"])
  }))

it.effect("reports a ping the monitor rejects without failing the host check", () =>
  Effect.gen(function*() {
    const { layer } = monitor(404)

    assert.isFalse(yield* sendHeartbeat(url, []).pipe(Effect.provide(layer)))
  }))

it.effect("reads an unset URL as off and rejects one that is not HTTPS", () =>
  Effect.gen(function*() {
    assert.isUndefined(yield* configured(""))
    assert.strictEqual(Redacted.value((yield* configured(Redacted.value(url)))!), Redacted.value(url))

    const error = yield* expectFailure(configured("http://monitor.example/ping"), { _tag: "HostUsage" })

    assert.notInclude(error.message, "monitor.example")
  }))

/**
 * How browser telemetry aggregates requests before a flush.
 */
import { assert, it } from "@effect/vitest"
import { aggregate } from "@envoyos/telemetry-browser/Histogram"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import { Effect } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

it.effect("reports 100 requests to one route as one histogram per flush", () =>
  Effect.gen(function*() {
    const samples = Requests.make()
    const client = Requests.observe(samples)(
      HttpClient.make((request) => Effect.succeed(HttpClientResponse.fromWeb(request, new Response("{}"))))
    )

    yield* Effect.forEach(
      Array.from({ length: 100 }, (_, index) => "https://api.example/system/runs/" + (1000 + index)),
      (url) => client.get(url),
      { discard: true }
    )

    const flush = aggregate(samples.take())

    assert.deepStrictEqual(flush.map(({ route, status }) => ({ route, status })), [
      { route: "GET /system/runs/:id", status: "2xx" }
    ])
    assert.strictEqual(flush[0]!.buckets.reduce((total, [, count]) => total + count, 0), 100)
    assert.deepStrictEqual(samples.take(), [])
  }))

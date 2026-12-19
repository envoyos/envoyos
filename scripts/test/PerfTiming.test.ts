import { NodeHttpServer } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

// The containers load this plain .mjs preload with --import. It patches node:http and exposes globals, not exports.
// oxlint-disable-next-line import/no-unassigned-import, effect/no-js-extension-imports
import "../perf/timing.mjs"

declare global {
  var benchEffect: <A, E, R>(E: typeof Effect, key: string, task: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}

const sqlMs = (header: string | undefined) => {
  const match = /(?:^|, )sql;dur=(\d+(?:\.\d+)?)/.exec(header ?? "")
  return match ? Number(match[1]) : undefined
}

it.live("charges timed work to the request whose fiber ran it", () =>
  Effect.gen(function*() {
    const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
    const client = yield* HttpClient.HttpClient
    const timing = (path: string) =>
      client.get(origin + path).pipe(Effect.map((response) => sqlMs(response.headers["server-timing"])))

    const pairs = yield* Effect.forEach(
      Array.from({ length: 20 }),
      () => Effect.all({ slow: timing("/slow"), fast: timing("/fast") }, { concurrency: "unbounded" }),
      { concurrency: "unbounded" }
    )

    assert.deepStrictEqual(pairs.map((pair) => pair.fast), Array.from({ length: 20 }, () => undefined))
    // Node timers may fire a fraction of a millisecond early by performance.now().
    for (const { slow } of pairs) assert.isAtLeast(slow ?? 0, 199)
  }).pipe(
    Effect.provide([
      HttpRouter.serve(
        Layer.mergeAll(
          HttpRouter.add(
            "GET",
            "/slow",
            globalThis.benchEffect(Effect, "sql", Effect.sleep("200 millis")).pipe(
              Effect.as(HttpServerResponse.empty({ status: 204 }))
            )
          ),
          HttpRouter.add("GET", "/fast", Effect.succeed(HttpServerResponse.empty({ status: 204 })))
        ),
        { disableLogger: true, disableListenLog: true }
      ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" }))),
      FetchHttpClient.layer
    ])
  ))

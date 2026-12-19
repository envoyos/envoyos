import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { ErrorReporter, reportCause } from "@envoyos/telemetry/errors/Reporter"
import { transport } from "@envoyos/telemetry/errors/Transport"
import { deliveryHealth } from "@envoyos/telemetry/operations/Health"
import { createHistory, LocalHistory } from "@envoyos/telemetry/operations/Local"
import { telemetry } from "@envoyos/telemetry/Telemetry"
import { expectFailure } from "@envoyos/testing/Failures"
import { Cause, ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer, HttpServerResponse } from "effect/http"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"

it.effect("sends grouped defects and private mapped coordinates without credentials or expected failures", () =>
  Effect.gen(function*() {
    const envelopes: Array<string> = []
    const receiver = HttpRouter.serve(
      HttpRouter.add(
        "POST",
        "/api/7/envelope/",
        Effect.fnUntraced(function*(request) {
          envelopes.push(yield* request.text)

          return HttpServerResponse.empty({ status: 200 })
        })
      ),
      { disableLogger: true, disableListenLog: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

    const fs = yield* FileSystem.FileSystem
    const directory = "research/scratchpad"
    const marker = randomUUID()

    yield* fs.makeDirectory(directory, { recursive: true })

    const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "private-maps-" })

    yield* fs.makeDirectory(root + "/release/alpha", { recursive: true })
    yield* fs.writeFileString(
      root + "/release/alpha/index.js.map",
      JSON.stringify({
        version: 3,
        file: "index.js",
        sources: ["../../Source.ts"],
        sourcesContent: [marker],
        names: [],
        mappings: "AAAA"
      })
    )

    yield* Effect.gen(function*() {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
      const dsn = new URL("/7", origin)
      dsn.username = marker

      const provider = ConfigProvider.fromUnknown({
        ERROR_PROVIDER: "sentry",
        ERROR_DSN: dsn.href,
        ERROR_MAPS: root
      })

      yield* Effect.gen(function*() {
        const reporter = yield* ErrorReporter
        const fault = new TypeError(marker, { cause: { secret: marker } })

        yield* reportCause(Cause.fail("Unauthorized"), "alpha")
        yield* reportCause(Cause.die(fault), "alpha")
        yield* reportCause(Cause.die(fault), "alpha")
        yield* reporter.capture({
          app: "alpha",
          platform: "browser",
          type: "ReferenceError",
          frame: { file: "index.js", line: 1, column: 1 }
        })
      }).pipe(
        Effect.withSpan("test"),
        Effect.provide(ErrorReporter.layer("release").pipe(Layer.provide(ConfigProvider.layer(provider))))
      )
    }).pipe(Effect.provide(receiver))

    assert.lengthOf(envelopes, 3)
    assert.notInclude(envelopes.join(""), marker)

    const events = envelopes.map((body) => JSON.parse(body.split("\n")[2]))

    assert.deepStrictEqual(events[0].fingerprint, events[1].fingerprint)
    assert.notStrictEqual(events[0].event_id, events[1].event_id)
    assert.strictEqual(events[0].release, "release")
    assert.match(events[0].contexts.trace.trace_id, /^[0-9a-f]{32}$/)
    assert.deepStrictEqual(events[2].exception.values[0].stacktrace.frames, [
      { filename: "Source.ts", lineno: 1, colno: 1, in_app: true }
    ])
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("sends only sanitized fault fields to the Axiom error dataset and honors internal mode", () =>
  Effect.gen(function*() {
    const marker = randomUUID()
    const events: Array<string> = []
    const receiver = HttpRouter.serve(
      HttpRouter.add(
        "POST",
        "/v1/ingest/errors",
        Effect.fnUntraced(function*(request) {
          if (request.headers.authorization !== "Bearer " + marker) return HttpServerResponse.empty({ status: 401 })

          events.push(yield* request.text)

          return HttpServerResponse.jsonUnsafe({ ingested: 1, failed: 0 })
        })
      ),
      { disableLogger: true, disableListenLog: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

    yield* Effect.gen(function*() {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
      const receive: typeof fetch = (input, init) => {
        assert.strictEqual(String(input), "https://eu-central-1.aws.edge.axiom.co/v1/ingest/errors")
        assert.strictEqual(init?.redirect, "manual")

        return fetch(origin + "/v1/ingest/errors", init)
      }
      const report = (mode: string) =>
        reportCause(Cause.die(new TypeError(marker)), "alpha").pipe(
          Effect.provide(ErrorReporter.layer("release")),
          Effect.provideService(FetchHttpClient.Fetch, receive),
          Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
            ERROR_PROVIDER: mode,
            ERROR_DSN: "invalid",
            AXIOM_DOMAIN: "eu-central-1.aws.edge.axiom.co",
            AXIOM_ERRORS: "errors",
            AXIOM_ERROR_TOKEN: marker
          })))
        )

      const internal = transport("release").pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ ERROR_PROVIDER: "internal" })))
      )
      const fault = { app: "alpha", platform: "server", type: "TypeError" } as const
      const missing = yield* internal
      const local = yield* internal.pipe(Effect.provideService(LocalHistory, createHistory()))

      assert.isFalse(yield* missing(fault, 0))
      assert.isTrue(yield* local(fault, 0))

      yield* report("internal")
      assert.isEmpty(events)
      yield* report("axiom")
      assert.lengthOf(events, 1)
      assert.notInclude(events[0], marker)
      assert.strictEqual(JSON.parse(events[0])[0].type, "TypeError")

      const unknown = yield* report("unknown").pipe(expectFailure({ _tag: "ConfigError" }))

      assert.match(unknown.message, /at \["ERROR_PROVIDER"\]/)
    }).pipe(Effect.provide(receiver))
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("retains internal errors with a remote collector and accounts for throttled and rejected signals", () =>
  Effect.gen(function*() {
    const marker = randomUUID()
    const bot = "bot123456:" + marker
    const bodies: Array<string> = []
    const receiver = HttpRouter.serve(
      HttpRouter.add(
        "POST",
        "/v1/:signal",
        Effect.fnUntraced(function*(request) {
          bodies.push(yield* request.text)
          if (request.url === "/v1/traces") {
            return HttpServerResponse.jsonUnsafe({ partialSuccess: { rejectedSpans: "1" } })
          }
          return HttpServerResponse.empty({ status: request.url === "/v1/logs" ? 503 : 200 })
        })
      ),
      { disableLogger: true, disableListenLog: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })))

    yield* Effect.gen(function*() {
      const origin = yield* HttpServer.addressFormattedWith(Effect.succeed)
      for (const mode of ["axiom", "grafana"]) {
        const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({
          TELEMETRY_PROVIDER: mode,
          TELEMETRY_ENDPOINT: origin,
          ERROR_PROVIDER: "internal"
        }))
        const before = yield* deliveryHealth("5m").pipe(Effect.provide(settings))

        const faults = yield* Effect.gen(function*() {
          const reporter = yield* ErrorReporter

          for (let i = 0; i < 6; i++) yield* reporter.capture({ platform: "server", app: "journal", type: "Error" })
          yield* Effect.void.pipe(Effect.withSpan("Telegram.check"))
          yield* Effect.logError(bot).pipe(Effect.annotateLogs({ operation: "/api/" + bot + "/sendMessage" }))
        }).pipe(
          Effect.withSpan("Telegram.send"),
          Effect.provide(ErrorReporter.layer("test")),
          Effect.andThen(deliveryHealth("5m")),
          Effect.provide(telemetry({ revision: "test", role: "scheduler" }).pipe(Layer.provideMerge(settings)))
        )

        const after = yield* deliveryHealth("5m").pipe(Effect.provide(settings))

        assert.lengthOf(faults.faults, 5)
        assert.isAbove(after.counts.redacted_messages, before.counts.redacted_messages ?? 0)
        assert.strictEqual(after.counts.errors_dropped, (before.counts.errors_dropped ?? 0) + 1)
        assert.strictEqual(after.counts.logs_dropped, (before.counts.logs_dropped ?? 0) + 1)
        assert.strictEqual(after.counts.traces_exported, (before.counts.traces_exported ?? 0) + 1)
        assert.strictEqual(after.counts.traces_dropped, (before.counts.traces_dropped ?? 0) + 1)
        assert.isAbove(after.counts.metrics_exported, before.counts.metrics_exported ?? 0)
      }
    }).pipe(Effect.provide(receiver))
    assert.include(bodies.join(""), "Telegram.send")
    assert.notInclude(bodies.join(""), marker)
  }).pipe(Effect.provide(NodeServices.layer)))

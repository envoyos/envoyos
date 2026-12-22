/**
 * Tests the assembled HTTP API: routes, reference, enrollment, discovery, errors, traces and installation requests.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { apiPolicy, referencePolicy } from "@envoyos/protocol/SecurityPolicy"
import { waterfall } from "@envoyos/telemetry/tracing/Waterfall"
import { Effect, FileSystem, Layer, Option, Tracer } from "effect"
import { HttpBody } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { HostDirectories } from "../../src/config/HostDirectories.ts"
import { installationStatus, requestInstallationChange } from "../../src/modules/workspace/Installation.ts"
import { domain } from "../fixtures/Applications.ts"
import { TestFailure } from "../fixtures/TestFailure.ts"
import { http } from "../setup/Http.ts"

const headers = { host: "api." + domain }

it.effect("exposes only enabled fixtures in the live routes and reference", () => Effect.gen(function*() {
  const client = yield* http("beta")
  const example = yield* client.get("/alpha/example", { headers })

  assert.deepStrictEqual(yield* example.json, { id: "alpha", name: "Alpha", revision: "test-release" })
  assert.strictEqual(example.headers["content-security-policy"], apiPolicy)
  assert.strictEqual((yield* client.get("/beta/example", { headers })).status, 404)

  const reference = yield* client.get("/openapi.json", { headers })
  const spec = yield* reference.text
  assert.include(spec, "\"/system/recovery/status\"")
  assert.include(spec, "\"/alpha/example\"")
  assert.notInclude(spec, "\"/beta/example\"")

  const page = yield* client.get("/docs", { headers })
  assert.strictEqual(page.status, 200)
  assert.strictEqual(page.headers["content-security-policy"], referencePolicy)
}))

it.effect("serves the API reference only with developer tools or fixtures", () => Effect.gen(function*() {
  const closed = yield* http("", undefined, "all", { FIXTURES: "false" })

  assert.strictEqual((yield* closed.get("/openapi.json", { headers })).status, 404)
  assert.strictEqual((yield* closed.get("/docs", { headers })).status, 404)

  const developer = yield* http("", undefined, "all", { FIXTURES: "false", OS_DEVELOPER_TOOLS: "true" })

  assert.strictEqual((yield* developer.get("/openapi.json", { headers })).status, 200)
  assert.strictEqual((yield* developer.get("/docs", { headers })).status, 200)
}))

it.effect("restricts the isolated enrollment server to the owner ceremony", () => Effect.gen(function*() {
  const client = yield* http("", undefined, "recovery")
  const auth = { host: domain }

  assert.strictEqual((yield* client.get("/health/ready", { headers })).status, 200)
  assert.strictEqual((yield* client.get("/auth", { headers: auth })).status, 404)
  assert.strictEqual((yield* client.get("/auth/browser.js", { headers: auth })).status, 404)
  assert.strictEqual(
    (yield* client.post("/identity/password", {
      headers: { host: domain, origin: "https://console." + domain }
    })).status,
    403
  )
  assert.strictEqual((yield* client.get("/", { headers: auth })).status, 404)
  assert.strictEqual((yield* client.get("/auth", { headers: { host: "auth." + domain } })).status, 404)
  assert.strictEqual((yield* client.get("/alpha/example", { headers })).status, 404)
  assert.strictEqual((yield* client.get("/", { headers: { host: "share." + domain } })).status, 404)
  assert.strictEqual((yield* client.post("/identity/begin", { headers: auth })).status, 404)
  assert.strictEqual((yield* client.post("/identity/pair", { headers: auth })).status, 404)
}))

it.effect("denies owner discovery even if a caller presents an arbitrary credential", () => Effect.gen(function*() {
  const client = yield* http()
  const result = yield* client.get("/system/applications", {
    headers: { ...headers, authorization: "Bearer untrusted" }
  })

  assert.strictEqual(result.status, 401)
  assert.deepStrictEqual(yield* result.json, { _tag: "Unauthorized" })

  assert.strictEqual((yield* client.get("/system/installation", { headers })).status, 401)
  const command = yield* client.post("/system/installation", {
    headers,
    body: HttpBody.jsonUnsafe({ action: "check" })
  })
  assert.strictEqual(command.status, 401)
}))

it.effect("accepts bounded messages without reflecting invalid payloads in errors", () => Effect.gen(function*() {
  const client = yield* http()
  const post = (message: string) => client.post("/alpha/example", { headers, body: HttpBody.jsonUnsafe({ message }) })
  const message = "x".repeat(256)
  assert.deepStrictEqual(yield* (yield* post(message)).json, { id: "alpha", message })

  const rejected = yield* post(message + "private")
  assert.strictEqual(rejected.status, 400)
  assert.deepStrictEqual(yield* rejected.json, { _tag: "Invalid", requestId: rejected.headers["x-request-id"] })
  assert.notInclude(yield* rejected.text, "private")
  assert.match(rejected.headers["x-trace-id"], /^[a-f0-9]{32}$/)
}))

it.effect("answers a defect with 503 and the request ID the response carries", () => Effect.gen(function*() {
  // The session lookup reaches a database that refuses connections, so the request fails with a defect.
  const client = yield* http()
  const response = yield* client.get("/alpha/session", {
    headers: { ...headers, cookie: "__Host-alpha=" + randomUUID() }
  })

  assert.strictEqual(response.status, 503)
  assert.deepStrictEqual(yield* response.json, { _tag: "Unavailable", requestId: response.headers["x-request-id"] })
}))

it.effect("exports typed failures without nested secrets or request payloads", () => Effect.gen(function*() {
  const spans: Array<object> = []
  const tracer = waterfall({ sample: 1, slowMs: 100, emit: (span) => spans.push(span) })
  const secret = "fixture-private-value"
  const nested = { credentials: { authorization: secret } }

  yield* Effect.fail({ reason: "Denied", nested }).pipe(
    Effect.withSpan("Access.authorize", { attributes: { payload: nested, "db.statement": secret } }),
    Effect.flip,
    Effect.provideService(Tracer.Tracer, tracer)
  )

  const exported = JSON.stringify(spans)

  assert.include(exported, "Denied")
  assert.notInclude(exported, secret)
}))

it.effect("exports only slow or failed SQL spans, unsampled, and counts every query on the request", () =>
  Effect.gen(function*() {
    type Exported = { name: string; attributes: ReadonlyArray<{ key: string; value: object }> }
    const query = (millis: number, failure = false) =>
      TestClock.adjust(millis).pipe(
        Effect.andThen(failure ? Effect.fail(new TestFailure({ reason: "unavailable" })) : Effect.void),
        Effect.withSpan("sql.execute", { attributes: { "db.query.text": "select 1" } }),
        Effect.ignore
      )
    const request = Effect.all([query(1), query(2), query(3), query(4), query(5), query(150), query(1, true)], {
      discard: true
    }).pipe(Effect.withSpan("http.request", { kind: "server", root: true }))
    const exported = Effect.fnUntraced(function*(sample: number) {
      const spans: Array<Exported> = []
      const tracer = waterfall({ sample, slowMs: 100, emit: (span) => spans.push(span as Exported) })
      yield* request.pipe(Effect.provideService(Tracer.Tracer, tracer))
      return spans
    })

    const sampled = yield* exported(1)
    const unsampled = yield* exported(0)

    assert.deepStrictEqual(sampled.map((span) => span.name), ["PostgreSQL SELECT", "PostgreSQL SELECT", "http.request"])
    assert.deepInclude(sampled[2].attributes, { key: "db.query.count", value: { doubleValue: 7 } })
    assert.deepStrictEqual(unsampled.map((span) => span.name), ["PostgreSQL SELECT", "PostgreSQL SELECT"])
  }))

it.effect("queues one reviewed release and refuses stale or competing installation requests", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const directory = yield* fs.makeTempDirectoryScoped()
    const key = (yield* fs.makeTempDirectoryScoped()) + "/control_key"
    yield* fs.writeFileString(key, "c".repeat(64))
    const environment = Layer.succeed(HostDirectories, {
      agent: Option.none(),
      control: Option.some({ directory, keyFile: key })
    })
    const approval = "a".repeat(64)
    const request = (version: string, digest = approval) =>
      requestInstallationChange({ action: "apply", version, approval: digest }).pipe(Effect.provide(environment))
    const status = installationStatus.pipe(Effect.provide(environment))

    assert.isNull(yield* status)

    yield* fs.writeFileString(
      directory + "/status.json",
      JSON.stringify({
        version: "0.1.0",
        available: "0.2.0",
        approval,
        channel: "stable",
        mode: "notify",
        checkedAt: 1000,
        apps: [],
        result: null
      })
    )

    assert.strictEqual((yield* Effect.flip(request("0.2.0", "b".repeat(64))))._tag, "InstallationConflict")
    assert.strictEqual((yield* Effect.flip(request("0.1.1")))._tag, "InstallationConflict")
    assert.isFalse((yield* status)?.pending)

    const simultaneous = yield* Effect.all([Effect.exit(request("0.2.0")), Effect.exit(request("0.2.0"))], {
      concurrency: "unbounded"
    })

    assert.strictEqual(simultaneous.filter((exit) => exit._tag === "Success").length, 1)
    assert.isTrue((yield* status)?.pending)
    assert.deepStrictEqual(JSON.parse(JSON.parse(yield* fs.readFileString(directory + "/request.json")).payload), {
      action: "apply",
      version: "0.2.0",
      approval
    })
  }).pipe(Effect.provide(NodeServices.layer)))

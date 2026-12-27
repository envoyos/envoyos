import { assert, it } from "@effect/vitest"
import { AccessDenied } from "@envoyos/sdk/Access"
import { Application, discover } from "@envoyos/sdk/Application"
import {
  Budget,
  Conflict,
  Invalid,
  Missing,
  PayloadTooLarge,
  QuotaExceeded,
  StaleRelease,
  UploadRejected
} from "@envoyos/sdk/Errors"
import { InstallationId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { generateObject, Intelligence } from "@envoyos/sdk/Intelligence"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, Fiber, Layer, Metric, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto"

import { make } from "../src/Cache.ts"
import { failureStatus, installed, InstalledSession, IssuerUnavailable } from "../src/Installed.ts"
import { services } from "../src/Services.ts"
import { observe } from "../src/Telemetry.ts"

// The issuer fake answers through promises, so work it starts finishes in real time. Retry until `check` holds while
// the test clock stays fixed.
const eventually = Effect.fnUntraced(function*(check: Effect.Effect<boolean>) {
  for (let attempt = 0; attempt < 250; attempt++) {
    if (yield* check) return

    yield* TestClock.withLive(Effect.sleep("5 millis"))
  }

  assert.fail("The condition did not hold after 250 checks")
})

type Mode =
  | "active"
  | "lost"
  | "missing"
  | "limited"
  | "revoked"
  | "outage"
  | "swapped"
  | "foreign"
  | "guest"
  | "denied"
  | "forged"

const journalApp = Application.make({
  id: "journal",
  profile: "data",
  name: "Journal",
  description: "Private journal",
  version: "1.0.0",
  surfaces: ["web", "api"],
  capabilities: { required: [], optional: ["ai.generate", "intelligence.use", "notifications.send", "telemetry.emit"] },
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
})

const origin = "https://journal.example.org"

// A Journal installation behind a fake issuer. `issuer.mode` picks how the issuer answers, `issuer.hold` delays each
// Authorize call, and `checks` lists the tokens of every Authorize call.
const journal = Effect.gen(function*() {
  const app = journalApp
  const issuerUrl = "https://api.example.org"
  const installation = InstallationId.make(randomUUID())
  const secret = randomBytes(32).toString("base64url")
  const key = createHmac("sha256", secret).update("envoyos:proof-key:1").digest("base64url")
  const state = randomBytes(32).toString("base64url")
  const code = randomBytes(32).toString("base64url")
  const token = randomBytes(32).toString("base64url")
  const issuer: { home: string; mode: Mode; hold: Promise<void> | undefined } = {
    home: "https://example.org",
    mode: "active",
    hold: undefined
  }
  let challenge = ""
  const checks: Array<string> = []
  const writes: Array<string> = []
  let watching = false

  const fetch: typeof globalThis.fetch = (url, init) => {
    const req = new Request(url, init)
    const mode = issuer.mode
    if (mode === "lost") {
      writes.push(req.url)
      return Promise.reject(new Error("Lost the response after sending"))
    }
    assert.strictEqual(req.url, "http://" + installation + ".issuer.invalid:8081/installed/session")
    assert.strictEqual(req.headers.get("authorization"), "Bearer " + secret)
    assert.strictEqual(req.redirect, "error")
    assert.isFalse(req.headers.has("cookie"))
    return req.json().then(async (input) => {
      // The watch connects and stays silent. Revocation pushes have their own test.
      if (input._tag === "Watch") watching = true
      if (input._tag === "Watch" || input._tag === "Telemetry") return new Promise<Response>(() => {})
      if (input._tag === "Authorize") {
        checks.push(input.token)
        if (issuer.hold) await issuer.hold
        if (input.token !== token) return new Response(null, { status: 401 })
      }
      const binding = { application: app.id, origin, issuer: issuerUrl, installation, _tag: input._tag }
      assert.containsSubset(input, binding)
      if (mode === "missing") return Response.json({ _tag: "Missing", requestId: "r" }, { status: 404 })
      if (mode === "limited") return Response.json({ _tag: "RateLimited", requestId: "r" }, { status: 429 })
      if (input._tag === "Begin") {
        challenge = input.challenge
        return Response.json({ ...binding, state, home: issuer.home })
      }
      if (input._tag === "Exchange") {
        assert.strictEqual(createHash("sha256").update(input.verifier).digest("base64url"), challenge)
        assert.strictEqual(input.state, state)
        assert.strictEqual(input.code, code)
        return Response.json({ ...binding, token })
      }
      assert.strictEqual(input.token, token)
      if (mode === "revoked") return new Response(null, { status: 401 })
      if (mode === "outage") return new Response(null, { status: 503 })
      if (input._tag === "Discover") {
        assert.strictEqual(input.resource, "summary")
        return Response.json({ ...binding, availability: { _tag: "Disabled" } })
      }
      if (input._tag === "Data") {
        if (input.payload.action === "structured") {
          assert.exists(input.payload.schema.$defs.Summary)
          return Response.json({
            ...binding,
            allowed: true,
            value: {
              id: randomUUID(),
              profile: "local",
              revision: 1,
              provider: "ollama",
              model: "llama",
              charge: "settled",
              text: "",
              object: { title: "Hello" },
              tools: [],
              reserved: 8,
              cost: 6
            }
          })
        }
        const frame = { ...binding, allowed: true, value: { type: "text", text: "Incomplete" } }
        return new Response(JSON.stringify(frame) + "\n", { headers: { "content-type": "application/x-ndjson" } })
      }
      const body = JSON.stringify({
        ...binding,
        _tag: undefined,
        installation: mode === "swapped" ? InstallationId.make(randomUUID()) : installation,
        token: createHash("sha256").update(mode === "foreign" ? "other" : input.token).digest("base64url"),
        actor: { id: "7c9e6679-7425-40de-944b-e07fc1f90ae7", kind: mode === "guest" ? "guest" : "owner", fresh: true },
        name: "My journal",
        csrf: "proof",
        revision: 1,
        operations: mode === "denied" ? ["telemetry.emit"] : ["ai.generate", "intelligence.use", "telemetry.emit"],
        issued: 0,
        ttl: 15000
      })
      const proof = createHmac("sha256", key).update("envoyos:decision:1:" + body).digest("base64url")
      return Response.json({ ...binding, body, proof: mode === "forged" ? proof.slice(1) + "A" : proof })
    })
  }
  const client = HttpClient.transformResponse(
    yield* HttpClient.HttpClient.pipe(Effect.provide(FetchHttpClient.layer)),
    (response) => Effect.provideService(response, FetchHttpClient.Fetch, fetch)
  )
  const auth = yield* installed(app).pipe(
    Effect.provideService(HttpClient.HttpClient, client),
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_ISSUER: issuerUrl,
      ENVOYOS_TRANSPORT: "private",
      ENVOYOS_ORIGIN: origin,
      ENVOYOS_INSTALLATION: installation,
      ENVOYOS_CREDENTIAL: secret
    })))
  )
  const generate = HttpRouter.add(
    "POST",
    "/generate",
    Effect.gen(function*() {
      const current = yield* InstalledSession
      assert.strictEqual((yield* discover(app, "intelligence.use", "summary"))._tag, "Disabled")
      const measured = Effect.succeed("private contents").pipe(observe("document.write"))
      assert.strictEqual(yield* measured, "private contents")
      assert.strictEqual(
        yield* Effect.flip(Effect.fail("sensitive error").pipe(observe("document.read"))),
        "sensitive error"
      )
      assert.strictEqual((yield* Effect.flip(current.check("billing.create", "entry/1")))._tag, "AccessDenied")
      const ai = yield* Intelligence.pipe(Effect.provide(services))
      const summary = yield* generateObject({
        role: "summary",
        key: randomUUID(),
        input: "Hello",
        privacy: "private"
      }, Schema.Struct({ title: Schema.String }).annotate({ identifier: "Summary" })).pipe(Effect.provide(services))
      assert.strictEqual(summary.title, "Hello")
      const interrupted = yield* Effect.flip(Stream.runCollect(ai.stream({
        role: "summary",
        key: randomUUID(),
        input: "Hello",
        privacy: "private"
      })))
      assert.strictEqual(interrupted.reason, "Interrupted")
      assert.strictEqual(interrupted.charge, "unresolved")

      const cache = make<string>(app, 1, 1000)
      const key = {
        resource: { app: app.id, kind: "entry", id: "1", revision: 1 },
        operation: "ai.generate",
        variant: "summary"
      }
      const read = (value: string) => cache.read(key, Effect.void, Effect.succeed(value))
      assert.strictEqual(yield* read("one"), "one")
      assert.strictEqual(yield* read("two"), "one")
      assert.strictEqual(
        yield* Effect.flip(cache.read(key, Effect.fail("revoked"), Effect.succeed("never"))),
        "revoked"
      )
      assert.isTrue(yield* cache.purge(key))
      assert.strictEqual(yield* read("three"), "three")
      assert.containsSubset(yield* cache.stats, { hits: 1, misses: 2 })
      return HttpServerResponse.text("allow")
    }).pipe(Effect.orDie)
  ).pipe(Layer.provide(auth.protectWith(() => ({ operation: "ai.generate", resource: "entry/1" }))))
  const live = HttpRouter.add(
    "GET",
    "/live",
    HttpServerResponse.stream(
      Stream.concat(Stream.make(new TextEncoder().encode("open")), Stream.never)
    )
  ).pipe(Layer.provide(auth.protect))
  const owner = HttpRouter.add(
    "GET",
    "/owner",
    auth.owner.pipe(Effect.match({
      onSuccess: ({ actor }) => HttpServerResponse.text(actor.id),
      onFailure: () => HttpServerResponse.empty({ status: 401 })
    }))
  )
  const { handler, dispose } = HttpRouter.toWebHandler(Layer.mergeAll(auth.routes, generate, live, owner), {
    disableLogger: true
  })
  yield* Effect.addFinalizer(() => Effect.promise(dispose))

  const request = (path: string, headers: Record<string, string> = {}) =>
    Effect.promise(() =>
      handler(
        new Request(origin + path, {
          method: path === "/generate" ? "POST" : "GET",
          headers: { host: "journal.example.org", ...headers }
        })
      )
    )
  const cookie = "__Host-installed=" + token

  // A starting watch drops every decision, so cases begin once it is connected.
  yield* eventually(Effect.sync(() => watching))

  return {
    auth,
    issuer,
    checks,
    writes,
    request,
    token,
    cookie,
    headers: { cookie, origin, "x-csrf": "proof" },
    flow: { state, code },
    session: "http://" + installation + ".issuer.invalid:8081/installed/session"
  }
})

// A decision lives 15 seconds.
const expire = TestClock.adjust("15 seconds")

it.effect("sends a login to the issuer's home only when it shares the site", () =>
  Effect.gen(function*() {
    const { request, issuer, flow } = yield* journal
    const location = Effect.map(request("/auth/login"), (response) => response.headers.get("location"))

    assert.strictEqual(yield* location, "https://example.org/auth/authorize?state=" + flow.state)

    issuer.home = "https://home.example.org"
    assert.strictEqual(yield* location, "https://home.example.org/auth/authorize?state=" + flow.state)

    issuer.home = "https://other.example.org"
    assert.isNull(yield* location)
  }))

it.effect("completes a login only with its flow cookie and keeps the token out of the session view", () =>
  Effect.gen(function*() {
    const { request, cookie, token, flow } = yield* journal

    const started = (yield* request("/auth/login")).headers.get("set-cookie")!
    assert.match(started, /HttpOnly/i)
    assert.match(started, /Secure/i)

    const callback = "/auth/callback?code=" + flow.code + "&state=" + flow.state
    assert.strictEqual((yield* request(callback)).status, 401)

    const completed = yield* request(callback, { cookie: started.split(";")[0] })
    assert.strictEqual(completed.headers.get("location"), "/")
    assert.include(completed.headers.get("set-cookie")!, cookie)

    assert.strictEqual((yield* request("/auth/session", { cookie, host: "other.example.org" })).status, 401)

    const session = yield* request("/auth/session", { cookie })
    assert.strictEqual(session.status, 200)
    assert.notInclude(yield* Effect.promise(() => session.text()), token)
    // Each visit keeps the owner's cookie for the longest age browsers accept, 400 days.
    assert.include(session.headers.get("set-cookie")!, cookie + "; Max-Age=34560000")
  }))

it.effect("refuses a write without the CSRF proof", () =>
  Effect.gen(function*() {
    const { request, cookie } = yield* journal

    assert.strictEqual((yield* request("/generate", { cookie, origin })).status, 401)
  }))

it.effect("reads the actor again once the decision expires", () =>
  Effect.gen(function*() {
    const { request, issuer, cookie } = yield* journal

    assert.strictEqual((yield* request("/owner", { cookie })).status, 200)

    issuer.mode = "guest"
    yield* expire
    assert.strictEqual((yield* request("/owner", { cookie })).status, 401)

    issuer.mode = "active"
    yield* expire
    assert.strictEqual((yield* request("/owner", { cookie })).status, 200)
  }))

it.effect("shares one Authorize call among concurrent requests for a token, for reads and writes", () =>
  Effect.gen(function*() {
    const { request, issuer, checks, cookie, token, headers } = yield* journal
    let resume!: () => void
    issuer.hold = new Promise<void>((resolve) => {
      resume = resolve
    })
    const other = randomBytes(32).toString("base64url")

    const concurrent = yield* Effect.forkChild(Effect.all([
      request("/auth/session", { cookie }),
      request("/auth/session", { cookie }),
      request("/auth/session", { cookie: "__Host-installed=" + other }),
      request("/generate", headers)
    ], { concurrency: "unbounded" }))
    yield* eventually(Effect.sync(() => checks.length === 2))
    resume()

    const responses = yield* Fiber.join(concurrent)
    assert.deepEqual(responses.map((response) => response.status), [200, 200, 401, 200])
    assert.deepEqual(checks.sort(), [token, other].sort())
  }))

it.effect("serves reads, a write and a scoped route from the decision until it expires", () =>
  Effect.gen(function*() {
    const { request, checks, cookie, token, headers } = yield* journal

    assert.strictEqual((yield* request("/auth/session", { cookie })).status, 200)
    checks.length = 0

    yield* TestClock.adjust("2 seconds")
    assert.strictEqual((yield* request("/auth/session", { cookie })).status, 200)
    yield* TestClock.adjust("2 seconds")
    assert.strictEqual((yield* request("/owner", { cookie })).status, 200)
    yield* TestClock.adjust("2 seconds")
    const reply = yield* request("/generate", headers)
    assert.strictEqual(yield* Effect.promise(() => reply.text()), "allow")
    assert.deepEqual(checks, [])

    yield* TestClock.adjust("9 seconds")
    assert.strictEqual((yield* request("/auth/session", { cookie })).status, 200)
    assert.deepEqual(checks, [token])
  }))

it.effect.each(
  [
    { mode: "denied", status: 403 },
    { mode: "guest", status: 403 },
    { mode: "swapped", status: 503 },
    { mode: "foreign", status: 503 },
    { mode: "forged", status: 503 },
    { mode: "outage", status: 503 },
    { mode: "revoked", status: 401 }
  ] as const
)("refuses a decision that fails verification or binding: $mode", ({ mode, status }) =>
  Effect.gen(function*() {
    const { request, issuer, checks, token, headers } = yield* journal

    issuer.mode = mode
    assert.strictEqual((yield* request("/generate", headers)).status, status)
    assert.deepEqual(checks, [token])
  }))

it.effect("never caches a failed reply, so the next request asks the issuer again", () =>
  Effect.gen(function*() {
    const { request, issuer, checks, token, headers } = yield* journal

    issuer.mode = "forged"
    assert.strictEqual((yield* request("/generate", headers)).status, 503)
    assert.strictEqual((yield* request("/generate", headers)).status, 503)
    assert.deepEqual(checks, [token, token])
  }))

it.effect("ends an open stream at the revalidation after the actor changed", () =>
  Effect.gen(function*() {
    const { request, issuer, cookie } = yield* journal

    const stream = yield* request("/live", { cookie })
    assert.strictEqual(stream.status, 200)
    const reader = stream.body!.getReader()
    assert.strictEqual(new TextDecoder().decode((yield* Effect.promise(() => reader.read())).value), "open")

    issuer.mode = "guest"
    yield* expire
    assert.isTrue((yield* Effect.promise(() => reader.read())).done)
  }))

it.effect("reads a response lost after sending as the retryable IssuerUnavailable", () =>
  Effect.gen(function*() {
    const { auth, issuer, writes, session } = yield* journal

    issuer.mode = "lost"
    const uncertain = yield* Effect.flip(
      auth.background(PrincipalId.make(randomUUID())).invoke("intelligence.use", "summary", {})
    )
    assert.equal(uncertain._tag, "IssuerUnavailable")
    assert.deepEqual(writes, [session])
  }))

it.effect("asks the issuer for preferences under the notifications grant, which covers them", () =>
  Effect.gen(function*() {
    const { auth, issuer, writes, session } = yield* journal

    issuer.mode = "lost"
    yield* auth.background(PrincipalId.make(randomUUID())).invoke("notifications.preferences", "*", null).pipe(
      expectFailure({ _tag: "IssuerUnavailable" })
    )
    assert.deepEqual(writes, [session])
  }))

it.effect.each(
  [
    { mode: "missing", failure: "Missing" },
    { mode: "limited", failure: "IssuerUnavailable" }
  ] as const
)("keeps a refusal's class and reads only a limit as retryable: $mode", ({ mode, failure }) =>
  Effect.gen(function*() {
    const { auth, issuer } = yield* journal

    issuer.mode = mode
    assert.equal(
      (yield* Effect.flip(auth.background(PrincipalId.make(randomUUID())).invoke("intelligence.use", "summary", {})))
        ._tag,
      failure
    )
  }))

it.effect("drops cached decisions on a pushed revocation and ends streams whose grant changed", () =>
  Effect.gen(function*() {
    const app = Application.make({
      id: "journal",
      profile: "data",
      name: "Journal",
      description: "Private journal",
      version: "1.0.0",
      surfaces: ["web", "api"],
      capabilities: { required: ["entries.read"], optional: [] },
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true },
      access: { actions: ["entries.read"], tester: false }
    })
    const origin = "https://journal.example.org"
    const issuer = "https://api.example.org"
    const installation = InstallationId.make(randomUUID())
    const secret = randomBytes(32).toString("base64url")
    const key = createHmac("sha256", secret).update("envoyos:proof-key:1").digest("base64url")
    const token = randomBytes(32).toString("base64url")
    const binding = { application: app.id, origin, issuer, installation }
    const grant = { id: InstallationId.make(randomUUID()), workspace: "family", actions: ["entries.read"], revision: 1 }
    const encoder = new TextEncoder()
    let watch!: ReadableStreamDefaultController<Uint8Array>
    let authorized = 0

    const fetch: typeof globalThis.fetch = (url, init) =>
      new Request(url, init).json().then((input) => {
        if (input._tag === "Watch") {
          return new Response(
            new ReadableStream<Uint8Array>({
              start: (controller) => {
                watch = controller
              }
            }),
            { headers: { "content-type": "application/x-ndjson" } }
          )
        }

        authorized++
        const body = JSON.stringify({
          ...binding,
          token: createHash("sha256").update(input.token).digest("base64url"),
          actor: { id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301", kind: "guest", fresh: false },
          grant: { ...grant, tester: false, expires: Date.UTC(2100, 0, 1) },
          csrf: "proof",
          revision: 1,
          name: "Journal",
          operations: ["entries.read"],
          issued: 0,
          ttl: 15000
        })
        const proof = createHmac("sha256", key).update("envoyos:decision:1:" + body).digest("base64url")
        return Response.json({ ...binding, _tag: "Authorize", body, proof })
      })
    const client = HttpClient.transformResponse(
      yield* HttpClient.HttpClient,
      (response) => Effect.provideService(response, FetchHttpClient.Fetch, fetch)
    )
    const auth = yield* installed(app, { allowGuests: true }).pipe(
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_ISSUER: issuer,
        ENVOYOS_TRANSPORT: "private",
        ENVOYOS_ORIGIN: origin,
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_CREDENTIAL: secret
      })))
    )
    const scope = auth.protectWith(() => ({ operation: "entries.read", resource: "entry/1" }))
    const routes = Layer.mergeAll(
      HttpRouter.add("GET", "/entry", HttpServerResponse.text("entry")),
      HttpRouter.add(
        "GET",
        "/live",
        HttpServerResponse.stream(Stream.concat(Stream.make(encoder.encode("open")), Stream.never))
      )
    ).pipe(Layer.provide(scope))
    const { handler, dispose } = HttpRouter.toWebHandler(routes, { disableLogger: true })
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const request = (path: string) =>
      Effect.promise(() =>
        handler(
          new Request(origin + path, { headers: { host: "journal.example.org", cookie: "__Host-installed=" + token } })
        )
      )
    const authorizes = (count: number) =>
      Effect.map(request("/entry"), (response) => response.status === 200 && authorized === count)
    const push = (generation: number) =>
      Effect.sync(() =>
        watch.enqueue(encoder.encode(JSON.stringify({ ...binding, _tag: "Revoked", generation }) + "\n"))
      )

    yield* eventually(Effect.sync(() => watch !== undefined))
    const stream = yield* request("/live")
    const reader = stream.body!.getReader()
    assert.strictEqual(new TextDecoder().decode((yield* Effect.promise(() => reader.read())).value), "open")
    assert.strictEqual((yield* request("/entry")).status, 200)
    assert.strictEqual(authorized, 1)

    // A revocation drops the decision. The open stream and the next request share one new Authorize call.
    yield* push(1)
    yield* eventually(authorizes(2))

    // The grant revision changed, so the open stream ends at the revalidation the push triggers.
    grant.revision = 2
    yield* push(2)
    assert.isTrue((yield* Effect.promise(() => reader.read())).done)
    assert.strictEqual(authorized, 3)

    // A dropped watch may have missed frames, so it drops every decision too.
    yield* Effect.sync(() => watch.close())
    yield* eventually(authorizes(4))
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("reports observed timings from a background buffer without waiting for the issuer", () =>
  Effect.gen(function*() {
    const app = Application.make({
      id: "journal",
      profile: "data",
      name: "Journal",
      description: "Private journal",
      version: "1.0.0",
      surfaces: ["web", "api"],
      capabilities: { required: [], optional: ["telemetry.emit"] },
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
    })
    const origin = "https://journal.example.org"
    const issuer = "https://api.example.org"
    const installation = InstallationId.make(randomUUID())
    const secret = randomBytes(32).toString("base64url")
    const key = createHmac("sha256", secret).update("envoyos:proof-key:1").digest("base64url")
    const token = randomBytes(32).toString("base64url")
    const binding = { application: app.id, origin, issuer, installation }
    const batches: Array<ReadonlyArray<unknown>> = []

    // The issuer never answers a watch or a telemetry batch.
    const fetch: typeof globalThis.fetch = (url, init) =>
      new Request(url, init).json().then((input) => {
        if (input._tag === "Telemetry") batches.push(input.measurements)
        if (input._tag !== "Authorize") return new Promise<Response>(() => {})

        const body = JSON.stringify({
          ...binding,
          token: createHash("sha256").update(input.token).digest("base64url"),
          actor: { id: "6ba7b810-9dad-41d1-80b4-00c04fd430c8", kind: "owner", fresh: false },
          csrf: "proof",
          revision: 1,
          name: "Journal",
          operations: ["telemetry.emit"],
          issued: 0,
          ttl: 15000
        })
        const proof = createHmac("sha256", key).update("envoyos:decision:1:" + body).digest("base64url")
        return Response.json({ ...binding, _tag: "Authorize", body, proof })
      })
    const client = HttpClient.transformResponse(
      yield* HttpClient.HttpClient,
      (response) => Effect.provideService(response, FetchHttpClient.Fetch, fetch)
    )
    const auth = yield* installed(app).pipe(
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_ISSUER: issuer,
        ENVOYOS_TRANSPORT: "private",
        ENVOYOS_ORIGIN: origin,
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_CREDENTIAL: secret
      })))
    )
    const routes = Layer.mergeAll(
      HttpRouter.add(
        "GET",
        "/observed",
        Effect.gen(function*() {
          const value = yield* Effect.succeed("private contents").pipe(observe("document.read"))
          yield* Effect.fail("sensitive error").pipe(observe("document.write"), expectFailure("sensitive error"))
          return HttpServerResponse.text(value)
        })
      ),
      HttpRouter.add(
        "GET",
        "/flood",
        Effect.gen(function*() {
          const { report } = yield* InstalledSession
          for (let index = 0; index < 600; index++) {
            yield* report!({ operation: "document.read", durationMs: 1, outcome: "Success" })
          }
          return HttpServerResponse.empty({ status: 204 })
        })
      )
    ).pipe(Layer.provide(auth.protect))
    const { handler, dispose } = HttpRouter.toWebHandler(routes, { disableLogger: true })
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const request = (path: string) =>
      Effect.promise(() =>
        handler(
          new Request(origin + path, { headers: { host: "journal.example.org", cookie: "__Host-installed=" + token } })
        )
      )
    const dropped = Metric.value(Metric.counter("application_telemetry_dropped_total", { incremental: true }))

    const observed = yield* request("/observed")
    assert.strictEqual(yield* Effect.promise(() => observed.text()), "private contents")
    // Give a send that ignored the interval time to arrive before checking that none did.
    yield* TestClock.withLive(Effect.sleep("20 millis"))
    assert.deepStrictEqual(batches, [])

    yield* TestClock.adjust("1 second")
    yield* eventually(Effect.sync(() => batches.length > 0))
    assert.lengthOf(batches, 1)
    assert.containsSubset(batches[0], [
      { operation: "document.read", outcome: "Success" },
      { operation: "document.write", outcome: "Failed" }
    ])

    // The sender waits on the silent issuer, so the buffer holds 512 of 600 measurements.
    const before = (yield* dropped).count
    assert.strictEqual((yield* request("/flood")).status, 204)
    assert.strictEqual((yield* dropped).count - before, 88)
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it("answers each installed session failure with its own status", () => {
  assert.deepStrictEqual(
    [
      new AccessDenied(),
      new IssuerUnavailable(),
      new Invalid(),
      new Budget(),
      new Missing(),
      new Conflict(),
      new UploadRejected({ reason: "Integrity" }),
      new StaleRelease(),
      new PayloadTooLarge(),
      new QuotaExceeded()
    ].map(failureStatus),
    [401, 503, 400, 402, 404, 409, 409, 409, 413, 413]
  )
})

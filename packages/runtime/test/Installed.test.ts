import { assert, it } from "@effect/vitest"
import { Application, discover } from "@envoyos/sdk/Application"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { generateObject, Intelligence } from "@envoyos/sdk/Intelligence"
import { Measurement } from "@envoyos/sdk/Telemetry"
import { ConfigProvider, Effect, Fiber, Layer, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpRouter, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { createHash, randomBytes, randomUUID } from "node:crypto"

import { make } from "../src/Cache.ts"
import { installed, InstalledSession } from "../src/Installed.ts"
import { services } from "../src/Services.ts"
import { observe } from "../src/Telemetry.ts"

it.effect(
  "exchanges a browser-bound verifier and checks online authorization on every request",
  () =>
    Effect.gen(function*() {
      const app = Application.make({
        id: "journal",
        name: "Journal",
        description: "Private journal",
        version: "1.0.0",
        surfaces: ["web"],
        capabilities: { required: [], optional: ["ai.generate", "intelligence.use", "telemetry.emit"] }
      })
      const origin = "https://journal.example.org"
      const issuer = "https://api.example.org"
      const installation = InstallationId.make(randomUUID())
      const secret = randomBytes(32).toString("base64url")
      const state = randomBytes(32).toString("base64url")
      const code = randomBytes(32).toString("base64url")
      const token = randomBytes(32).toString("base64url")
      const reports: Array<unknown> = []
      let home = "https://example.org"
      let challenge = ""
      let mode = "active"
      const checks: Array<string> = []
      const writes: Array<string> = []
      let resume!: () => void
      let hold: Promise<void> | undefined

      const fetch: typeof globalThis.fetch = (url, init) => {
        const req = new Request(url, init)
        if (mode === "lost") {
          writes.push(req.url)
          return Promise.reject(new Error("Lost the response after sending"))
        }
        assert.strictEqual(req.url, "http://" + installation + ".issuer.invalid:8081/installed/session")
        assert.strictEqual(req.headers.get("authorization"), "Bearer " + secret)
        assert.strictEqual(req.redirect, "error")
        assert.isFalse(req.headers.has("cookie"))
        return req.json().then(async (input) => {
          if (input._tag === "Session") {
            checks.push(input.token)
            if (hold) await hold
            if (input.token !== token) return new Response(null, { status: 401 })
          }
          const binding = { application: app.id, origin, issuer, installation, _tag: input._tag }
          assert.containsSubset(input, binding)
          if (mode === "missing") return Response.json({ _tag: "Missing", requestId: "r" }, { status: 404 })
          if (mode === "limited") return Response.json({ _tag: "RateLimited", requestId: "r" }, { status: 429 })
          if (input._tag === "Begin") {
            challenge = input.challenge
            return Response.json({ ...binding, state, home })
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
            if (input.operation === "telemetry.emit") {
              reports.push(input.payload)
              return Response.json({ ...binding, allowed: false, value: null })
            }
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
          if (input._tag === "Check") {
            assert.strictEqual(input.operation, "ai.generate")
            assert.strictEqual(input.resource, "entry/1")
            return Response.json({
              ...binding,
              decision: mode === "limit" ? "limit" : "allow",
              source: "grant",
              reason: "granted"
            })
          }
          return Response.json({
            ...binding,
            installation: mode === "swapped" ? InstallationId.make(randomUUID()) : installation,
            actor: { id: "alice", kind: mode === "guest" ? "guest" : "owner", fresh: true },
            name: "My journal",
            csrf: "proof",
            revision: 1
          })
        })
      }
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
      const generate = HttpRouter.add(
        "POST",
        "/generate",
        Effect.gen(function*() {
          const current = yield* InstalledSession
          if (mode === "active") {
            assert.strictEqual((yield* discover(app, "intelligence.use", "summary"))._tag, "Disabled")
          }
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

          const cache = make<string>(1, 1000)
          const key = {
            resource: { installation, kind: "entry", id: "1", revision: 1, sensitivity: "private" as const },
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
      const login = yield* request("/auth/login")
      assert.strictEqual(login.headers.get("location"), "https://example.org/auth/authorize?state=" + state)
      home = "https://home.example.org"
      assert.strictEqual(
        (yield* request("/auth/login")).headers.get("location"),
        home + "/auth/authorize?state=" + state
      )
      home = "https://other.example.org"
      assert.isNull((yield* request("/auth/login")).headers.get("location"))
      home = "https://example.org"
      const flow = (yield* request("/auth/login")).headers.get("set-cookie")!
      assert.match(flow, /HttpOnly/i)
      assert.match(flow, /Secure/i)
      const callback = "/auth/callback?code=" + code + "&state=" + state
      assert.strictEqual((yield* request(callback)).status, 401)
      const completed = yield* request(callback, { cookie: flow.split(";")[0] })
      assert.strictEqual(completed.headers.get("location"), "/")
      const cookie = "__Host-installed=" + token
      assert.include(completed.headers.get("set-cookie")!, cookie)
      assert.strictEqual((yield* request("/auth/session", { cookie, host: "other.example.org" })).status, 401)
      assert.strictEqual((yield* request("/owner", { cookie })).status, 200)
      mode = "guest"
      assert.strictEqual((yield* request("/owner", { cookie })).status, 401)
      mode = "active"
      const session = yield* request("/auth/session", { cookie })
      assert.strictEqual(session.status, 200)
      assert.notInclude(yield* Effect.promise(() => session.text()), token)
      assert.strictEqual((yield* request("/generate", { cookie, origin })).status, 401)
      const headers = { cookie, origin, "x-csrf": "proof" }
      checks.length = 0
      hold = new Promise<void>((resolve) => {
        resume = resolve
      })
      const other = randomBytes(32).toString("base64url")
      const concurrent = yield* Effect.forkChild(Effect.all([
        request("/auth/session", { cookie }),
        request("/auth/session", { cookie }),
        request("/auth/session", { cookie: "__Host-installed=" + other }),
        request("/generate", headers)
      ], { concurrency: "unbounded" }))
      yield* Effect.promise(() => new Promise<void>((resolve) => setImmediate(resolve)))
      resume()
      hold = undefined
      const responses = yield* Fiber.join(concurrent)
      assert.deepEqual(responses.map((response) => response.status), [200, 200, 401, 200])
      assert.deepEqual(checks.sort(), [token, token, other].sort())
      reports.length = 0
      const reply = yield* request("/generate", headers)
      assert.strictEqual(yield* Effect.promise(() => reply.text()), "allow")
      const measurements = yield* Schema.decodeUnknownEffect(Schema.Array(Measurement), { onExcessProperty: "error" })(
        reports
      )
      assert.deepStrictEqual(measurements.map((item) => item.outcome), ["Success", "Failed"])
      const stream = yield* request("/live", { cookie })
      assert.strictEqual(stream.status, 200)
      const reader = stream.body!.getReader()
      assert.strictEqual(new TextDecoder().decode((yield* Effect.promise(() => reader.read())).value), "open")
      for (
        const [reason, status] of [
          ["limit", 403],
          ["guest", 403],
          ["swapped", 503],
          ["outage", 503],
          ["revoked", 401]
        ] as const
      ) {
        mode = reason
        assert.strictEqual((yield* request("/generate", headers)).status, status)
      }
      yield* TestClock.adjust("5 seconds")
      assert.isTrue((yield* Effect.promise(() => reader.read())).done)

      mode = "lost"
      const uncertain = yield* Effect.flip(auth.background(randomUUID()).invoke("intelligence.use", "summary", {}))
      assert.equal(uncertain._tag, "IssuerUnavailable")
      assert.deepEqual(writes, ["http://" + installation + ".issuer.invalid:8081/installed/session"])

      // A refusal keeps its class and is final; only a limit or an outage reads as the retryable IssuerUnavailable.
      const invoke = auth.background(randomUUID()).invoke("intelligence.use", "summary", {})
      mode = "missing"
      assert.equal((yield* Effect.flip(invoke))._tag, "Missing")
      mode = "limited"
      assert.equal((yield* Effect.flip(invoke))._tag, "IssuerUnavailable")
    }).pipe(Effect.provide(FetchHttpClient.layer))
)

it.effect("returns a cache load that races an invalidation without storing it", () =>
  Effect.gen(function*() {
    const installation = InstallationId.make(randomUUID())
    const session = InstalledSession.of({
      installation,
      name: "Journal",
      revision: 1,
      actor: { id: "owner", kind: "owner", fresh: true },
      csrf: "",
      check: () =>
        Effect.succeed(
          {
            _tag: "Check",
            installation,
            application: "journal",
            issuer: "https://api.example.org",
            origin: "https://journal.example.org",
            decision: "allow",
            reason: "",
            source: ""
          } as const
        ),
      invoke: () => Effect.die("unused")
    })
    const cache = make<string>()
    const key = {
      resource: { installation, kind: "entry", id: "1", revision: 1, sensitivity: "private" as const },
      operation: "entry.read",
      variant: "summary"
    }
    const racing = Effect.gen(function*() {
      yield* cache.invalidate(key.resource)
      return "loaded during a revision bump"
    })

    const read = (load: Effect.Effect<string>) =>
      cache.read(key, Effect.void, load).pipe(Effect.provideService(InstalledSession, session))

    assert.strictEqual(yield* read(racing), "loaded during a revision bump")
    assert.strictEqual(yield* read(Effect.succeed("reloaded")), "reloaded")
    assert.containsSubset(yield* cache.stats, { hits: 0, misses: 2, size: 1 })
  }))

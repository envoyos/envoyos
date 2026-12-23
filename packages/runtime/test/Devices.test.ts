import { assert, it } from "@effect/vitest"
import { Application } from "@envoyos/sdk/Application"
import { DeviceId, InstallationId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, PubSub } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomBytes, randomUUID } from "node:crypto"

import { make } from "../src/Devices.ts"
import { installed } from "../src/Installed.ts"

it.effect("reuses a verified answer until the process's one watch reports the device revoked", () =>
  Effect.gen(function*() {
    const origin = "https://clipper.example.org"
    const issuer = "https://api.example.org"
    const installation = InstallationId.make(randomUUID())
    const secret = randomBytes(32).toString("base64url")
    const token = randomBytes(32).toString("base64url")
    const device = DeviceId.make(randomUUID())
    const binding = { application: "clipper", origin, issuer, installation }
    const encoder = new TextEncoder()
    let watch: ReadableStreamDefaultController<Uint8Array> | undefined
    let watches = 0
    let verifies = 0
    let revoked = false

    const fetch: typeof globalThis.fetch = (url, init) =>
      new Request(url, init).json().then((input) => {
        if (input._tag === "Watch") {
          watches++
          return new Response(
            new ReadableStream<Uint8Array>({
              start: (controller) => {
                watch = controller
              }
            }),
            { headers: { "content-type": "application/x-ndjson" } }
          )
        }

        verifies++
        assert.strictEqual(input.token, token)
        if (revoked) return Response.json({ _tag: "Unauthorized", requestId: "r" }, { status: 401 })

        return Response.json({
          ...binding,
          _tag: "Verify",
          device,
          owner: randomUUID(),
          scopes: ["clips.write"],
          expires: Date.UTC(2100, 0, 1)
        })
      })
    const client = HttpClient.transformResponse(
      yield* HttpClient.HttpClient,
      (response) => Effect.provideService(response, FetchHttpClient.Fetch, fetch)
    )
    const app = Application.make({
      id: "clipper",
      profile: "data",
      name: "Clipper",
      description: "Web clipper",
      version: "1.0.0",
      surfaces: ["api"],
      capabilities: { required: ["devices.pair"], optional: [] },
      database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
    })
    const { devices } = yield* Effect.gen(function*() {
      const auth = yield* installed(app)
      return { devices: yield* make(app, auth.signals) }
    }).pipe(
      Effect.provideService(HttpClient.HttpClient, client),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_ISSUER: issuer,
        ENVOYOS_TRANSPORT: "private",
        ENVOYOS_ORIGIN: origin,
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_CREDENTIAL: secret
      })))
    )
    const reports = yield* devices.revoked

    // The fake answers through promises, so the watch connects in real time while the test clock stays fixed.
    const connected = () => watch !== undefined
    for (let attempt = 0; !connected() && attempt < 250; attempt++) yield* TestClock.withLive(Effect.sleep("5 millis"))
    assert.containsSubset(yield* devices.verify(token), { device, scopes: ["clips.write"] })
    yield* devices.verify(token)
    assert.strictEqual(verifies, 1)

    revoked = true
    watch!.enqueue(encoder.encode(JSON.stringify({ ...binding, _tag: "DeviceRevoked", device }) + "\n"))

    assert.strictEqual(yield* PubSub.take(reports), device)
    yield* devices.verify(token).pipe(expectFailure({ _tag: "AccessDenied" }))
    assert.strictEqual(verifies, 2)
    assert.strictEqual(watches, 1)
  }).pipe(Effect.provide(FetchHttpClient.layer)))

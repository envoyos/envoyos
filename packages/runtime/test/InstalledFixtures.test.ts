import { assert, it } from "@effect/vitest"
import { AccessDenied } from "@envoyos/sdk/Access"
import { Application } from "@envoyos/sdk/Application"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { issuer, session } from "@envoyos/testing/Installed"
import { ConfigProvider, Effect, Layer } from "effect"
import { HttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { randomBytes, randomUUID } from "node:crypto"

import { installed, InstalledSession } from "../src/Installed.ts"

const app = Application.make({
  id: "notes",
  profile: "data",
  name: "Notes",
  description: "Notes",
  version: "1.0.0",
  surfaces: ["web", "api"],
  capabilities: { required: [], optional: ["storage.objects.read", "storage.objects.write"] },
  database: { minimum: 2, recommended: 3, listeners: 0, workflows: 0, requiresIssuer: true }
})

const origin = "https://notes.example.org"
const issuerUrl = "https://api.example.org"

// The fake issuer serves `installed()` itself, so these cases prove its decisions verify and its data calls route
// through the real session.
const notes = Effect.gen(function*() {
  const installation = InstallationId.make(randomUUID())
  const credential = randomBytes(32).toString("base64url")
  const owner = randomBytes(32).toString("base64url")
  const reads: Array<string> = []

  const client = issuer({
    issuer: issuerUrl,
    origin,
    installation,
    application: app.id,
    credential,
    decision: (token) => token === owner ? { operations: ["storage.objects.read"], csrf: "proof" } : undefined,
    data: ({ resource }) => {
      reads.push(resource)
      return resource === "gone" ? Effect.fail(new AccessDenied()) : Effect.succeed({ resource })
    }
  })
  const auth = yield* installed(app).pipe(
    Effect.provideService(HttpClient.HttpClient, client),
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_ISSUER: issuerUrl,
      ENVOYOS_ORIGIN: origin,
      ENVOYOS_INSTALLATION: installation,
      ENVOYOS_CREDENTIAL: credential
    })))
  )

  const call = HttpRouter.add(
    "GET",
    "/call",
    Effect.gen(function*() {
      const current = yield* InstalledSession
      const query = new URL((yield* HttpServerRequest.HttpServerRequest).url, origin).searchParams
      const value = yield* current.invoke(query.get("operation") ?? "", query.get("resource") ?? "", null)
      return HttpServerResponse.jsonUnsafe(value)
    }).pipe(Effect.catchTag("AccessDenied", () => Effect.succeed(HttpServerResponse.empty({ status: 403 }))))
  ).pipe(Layer.provide(auth.protect))
  const { handler, dispose } = HttpRouter.toWebHandler(Layer.mergeAll(auth.routes, call), { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(dispose))

  const request = (path: string, token = owner) =>
    Effect.promise(() =>
      handler(
        new Request(origin + path, { headers: { host: "notes.example.org", cookie: "__Host-installed=" + token } })
      )
    )

  return { request, reads }
})

it.effect("signs decisions that installed() verifies", () =>
  Effect.gen(function*() {
    const { request } = yield* notes

    const signedIn = yield* request("/auth/session")
    assert.strictEqual(signedIn.status, 200)
    assert.strictEqual((yield* Effect.promise(() => signedIn.json())).csrf, "proof")

    assert.strictEqual((yield* request("/auth/session", randomBytes(32).toString("base64url"))).status, 401)
  }))

it.effect("routes granted data calls to the handler and refuses the rest", () =>
  Effect.gen(function*() {
    const { request, reads } = yield* notes
    const status = (path: string) => Effect.map(request(path), (response) => response.status)

    const read = yield* request("/call?operation=storage.objects.read&resource=note/7")
    assert.deepStrictEqual(yield* Effect.promise(() => read.json()), { resource: "note/7" })

    assert.strictEqual(yield* status("/call?operation=storage.objects.write&resource=note/7"), 403)
    assert.strictEqual(yield* status("/call?operation=storage.objects.read&resource=gone"), 403)
    assert.deepStrictEqual(reads, ["note/7", "gone"])
  }))

it.effect("builds a session that allows only granted operations", () =>
  Effect.gen(function*() {
    const installation = InstallationId.make(randomUUID())
    const value = yield* session({
      installation,
      operations: ["storage.objects.read"],
      data: ({ operation }) => Effect.succeed(operation)
    })
    const layer = Layer.succeed(InstalledSession, value)

    const result = yield* Effect.gen(function*() {
      const current = yield* InstalledSession
      return {
        allowed: (yield* current.check("storage.objects.read", "note/1")).decision,
        denied: (yield* current.check("storage.objects.write", "note/1")).decision,
        read: yield* current.invoke("storage.objects.read", "note/1", null),
        write: (yield* Effect.flip(current.invoke("storage.objects.write", "note/1", null)))._tag
      }
    }).pipe(Effect.provide(layer))

    assert.deepStrictEqual(result, {
      allowed: "allow",
      denied: "deny",
      read: "storage.objects.read",
      write: "AccessDenied"
    })
    assert.strictEqual(value.installation, installation)
    assert.strictEqual(value.actor.kind, "owner")
  }))

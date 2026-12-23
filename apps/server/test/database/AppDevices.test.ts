/**
 * Installed apps pair their own clients through Core: which apps and scopes may pair, and how a verify and a
 * revocation reach the app that owns the client.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Reply } from "@envoyos/api/Installed"
import { withInstalled } from "@envoyos/applications/Registry"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { Wakeups } from "@envoyos/database/Wakeups"
import { pair, poll, reviewPairing, revokeDevice } from "@envoyos/identity/access/Devices"
import type { Actor } from "@envoyos/identity/Contract"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { StorageConfig } from "@envoyos/storage/StorageConfig"
import { expectFailure } from "@envoyos/testing/Failures"
import { Clock, Effect, Layer, Result, Schema } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import { TestClock } from "effect/testing"

import { AccessRevocations } from "../../src/modules/identity/AccessRevocations.ts"
import { installedRoutes } from "../../src/modules/identity/Installed.ts"
import { eventually } from "../fixtures/Eventually.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { receiver } from "../fixtures/Model.ts"
import { inRequest } from "../fixtures/Request.ts"
import { serverServices } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, Wakeups.layer.pipe(Layer.provideMerge(runtime))))

const clientManifest = {
  profile: "data",
  surfaces: ["web", "api"],
  devices: {
    scopes: [
      { name: "entries.read", label: "Read your entries", risk: "read" },
      { name: "entries.write", label: "Save clipped pages", risk: "write" }
    ]
  },
  capabilities: { required: [], optional: ["devices.pair"] }
} as const

// Two apps that pair clients and one that does not, the installed routes with live revocation pushes, and the
// steps of one pairing.
const pairing = Effect.gen(function*() {
  const clipper = yield* seedInstallation({ slug: "clipper", grants: ["devices.pair"], manifest: clientManifest })
  const other = yield* seedInstallation({
    slug: "other",
    grants: ["devices.pair"],
    manifest: clientManifest,
    owner: clipper.owner
  })
  const plain = yield* seedInstallation({ slug: "plain", grants: [], owner: clipper.owner })
  const { db, actor } = clipper
  const now = yield* TestClock.withLive(Clock.currentTimeMillis)

  const host = "api.os.localhost"
  const branding = Result.getOrThrow(resolveBranding({ OS_HOME_SUBDOMAIN: "home" }))
  const { services } = yield* receiver
  const routes = installedRoutes({ branding }).pipe(
    Layer.provideMerge([
      Layer.succeed(Database, db),
      Layer.succeed(StorageProvider, yield* StorageProvider),
      Layer.succeed(StorageConfig, yield* StorageConfig),
      Layer.succeed(TelegramConfig, yield* TelegramConfig),
      AccessRevocations.listen.pipe(
        Layer.provideMerge(AccessRevocations.layer),
        Layer.provide(Layer.succeed(Wakeups, yield* Wakeups))
      ),
      FetchHttpClient.layer,
      NodeServices.layer,
      ReadCache.layer.pipe(Layer.provide(NodeServices.layer)),
      serverServices,
      TelegramConfig.layer,
      services
    ])
  )
  const api = HttpRouter.toWebHandler(routes, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  // Speaks for `app` with its own credential.
  const send = (app: typeof clipper, input: object) =>
    Effect.promise(() =>
      api.handler(
        new Request("https://" + host + "/installed/session", {
          method: "POST",
          headers: { host, authorization: "Bearer " + app.token, "content-type": "application/json" },
          body: JSON.stringify({
            installation: app.installation.id,
            application: app.installation.slug,
            origin: app.installation.origin,
            issuer: "https://" + host,
            protocol: 1,
            ...input
          })
        })
      )
    )

  const step = <A, E, R>(work: Effect.Effect<A, E, R>, as?: Actor) =>
    db.transaction((tx) => withInstalled(work).pipe(inRequest(tx, as, { now })))

  const start = (app: typeof clipper, scopes: ReadonlyArray<string>) =>
    step(pair({ label: "Clipper for Firefox", kind: "app", app: app.installation.slug, scopes }))

  const paired = Effect.fnUntraced(function*(app: typeof clipper, scopes: ReadonlyArray<string>) {
    const started = yield* start(app, scopes)
    const review = yield* step(reviewPairing({ code: started.code }, true), actor)
    const issued = yield* step(poll({ poll: started.poll }))
    if (issued.status !== "approved") return assert.fail("Expected an issued token")

    return { id: started.id, token: issued.token, review }
  })

  return { clipper, other, plain, actor, send, step, start, paired }
})

layer(Postgres.layer, { timeout: "90 seconds" })("App devices", (it) => {
  it.effect("refuses to pair a client for an app that declares no devices", () =>
    inRuntime(Effect.gen(function*() {
      const { start, plain } = yield* pairing

      const failure = yield* start(plain, ["entries.read"]).pipe(expectFailure({ _tag: "Invalid" }))

      assert.strictEqual(failure.field, "app")
    })))

  it.effect("refuses a scope the app does not declare", () =>
    inRuntime(Effect.gen(function*() {
      const { start, clipper } = yield* pairing

      const failure = yield* start(clipper, ["entries.read", "entries.delete"]).pipe(
        expectFailure({ _tag: "Invalid" })
      )

      assert.strictEqual(failure.field, "scopes")
    })))

  it.effect("verifies a paired client until the owner revokes it, and tells the app's watch", () =>
    inRuntime(Effect.gen(function*() {
      const { send, step, paired, clipper, actor } = yield* pairing
      const wakeups = yield* Wakeups

      const device = yield* paired(clipper, ["entries.write"])

      assert.deepStrictEqual("application" in device.review ? device.review.application : undefined, {
        name: "Receipts",
        scopes: [{ name: "entries.write", label: "Save clipped pages", risk: "write" }]
      })

      const verified = yield* send(clipper, { _tag: "Verify", token: device.token })
      assert.strictEqual(verified.status, 200)
      assert.containsSubset(yield* Schema.decodeUnknownEffect(Reply)(yield* Effect.promise(() => verified.json())), {
        _tag: "Verify",
        device: device.id,
        owner: actor.id,
        scopes: ["entries.write"]
      })

      yield* eventually(wakeups.listening)
      const watch = yield* send(clipper, { _tag: "Watch" })
      const frames = watch.body!.pipeThrough(new TextDecoderStream()).getReader()
      const alive = yield* Effect.promise(() => frames.read())
      assert.include(alive.value, "\"Alive\"")

      yield* step(revokeDevice({ id: device.id }), actor)
      assert.strictEqual((yield* send(clipper, { _tag: "Verify", token: device.token })).status, 401)

      // Bounded and stopped at the end of the stream, so a missing frame fails here instead of spinning.
      let received = ""
      for (let read = 0; read < 20 && !received.includes("DeviceRevoked"); read++) {
        const next = yield* Effect.promise(() => frames.read())
        if (next.done) break
        received += next.value
      }
      yield* Effect.promise(() => frames.cancel())

      const frame = received.split("\n").find((line) => line.includes("DeviceRevoked"))
      if (frame === undefined) return assert.fail("The watch ended without DeviceRevoked: " + received)
      assert.containsSubset(JSON.parse(frame), { _tag: "DeviceRevoked", device: device.id })
    })))

  it.effect("refuses to verify one app's client for another app", () =>
    inRuntime(Effect.gen(function*() {
      const { send, paired, clipper, other } = yield* pairing

      const device = yield* paired(clipper, ["entries.read"])

      assert.strictEqual((yield* send(other, { _tag: "Verify", token: device.token })).status, 401)
      assert.strictEqual((yield* send(clipper, { _tag: "Verify", token: device.token })).status, 200)
    })))
})

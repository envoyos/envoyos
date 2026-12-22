import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert } from "@effect/vitest"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { Clock, ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { randomUUID } from "node:crypto"

import { searchEmbedder } from "../../src/modules/ai/SearchEmbedder.ts"
import { operations } from "../../src/modules/workspace/http.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { serverServices } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

export const exerciseReleaseFreshness = Effect.gen(function*() {
  const { runtime } = yield* Postgres
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs.makeTempDirectoryScoped()
  const now = yield* Clock.currentTimeMillis
  const approval = "a".repeat(64)

  yield* fs.writeFileString(
    directory + "/status.json",
    JSON.stringify({
      version: "0.1.0",
      available: "0.2.0",
      approval,
      rollback: { version: "0.0.9", approval, compatible: true },
      channel: "stable",
      mode: "notify",
      checkedAt: now,
      apps: [],
      result: null
    })
  )

  const control = ConfigProvider.layer(
    ConfigProvider.fromUnknown({ OS_CONTROL_DIR: directory, CONTROL_KEY_FILE: directory + "/control_key" })
  )
  const { group, layer: routes } = operations([])
  const server = HttpRouter.serve(
    HttpApiBuilder.layer(HttpApi.make("workspace").add(group)).pipe(
      Layer.provide(routes),
      Layer.provide([ownerSession([]), freshSignIn])
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provide(searchEmbedder),
    Layer.provide(serverServices.pipe(Layer.provide(control))),
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(runtime),
    Layer.provide([
      Credentials.optionalLayer.pipe(Layer.provide([NodeServices.layer, FetchHttpClient.layer])),
      ReadCache.layer.pipe(Layer.provide(NodeServices.layer)),
      control
    ])
  )

  yield* Effect.gen(function*() {
    const db = yield* Database
    const client = yield* HttpClient.HttpClient
    const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
    const token = randomUUID()
    const [family] = yield* db.insert(families).values({
      subject: randomUUID(),
      digest: randomUUID(),
      kind: "owner",
      verified: now - 300000,
      expires: now + 600000
    }).returning()
    yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

    const headers = {
      host,
      origin: "https://console.example.test",
      cookie: appCookie("system") + "=" + token,
      "x-csrf": proof(token, "system")
    }
    const post = (body: object) =>
      client.execute(
        HttpClientRequest.post("/system/installation", { headers }).pipe(HttpClientRequest.bodyJsonUnsafe(body))
      )
    const changes = [
      { action: "apply", version: "0.2.0", approval },
      { action: "rollback", version: "0.0.9", approval },
      { action: "schedule", version: "0.2.0", approval, zone: "UTC", hour: 3 }
    ]

    for (const change of changes) {
      const stale = yield* post(change)

      assert.strictEqual(stale.status, 403, change.action)
      assert.deepStrictEqual(yield* stale.json, { _tag: "FreshSignInRequired" })
    }
    assert.isFalse(yield* fs.exists(directory + "/request.json"))

    // Nothing is scheduled, so a stale cancel reaches the release check and conflicts instead of asking to sign in.
    assert.strictEqual((yield* post({ action: "cancel", version: "0.2.0" })).status, 409)
  }).pipe(Effect.provide(server))
}).pipe(Effect.scoped, Effect.provide(NodeServices.layer))

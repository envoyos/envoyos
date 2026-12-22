import { NodeHttpServer } from "@effect/platform-node"
import { assert } from "@effect/vitest"
import { system } from "@envoyos/api/Api"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { Clock, ConfigProvider, Effect, Layer } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { randomUUID } from "node:crypto"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { dashboardRoutes } from "../../src/modules/system/Dashboard.ts"
import { ownerRoutes } from "../../src/modules/system/http.ts"
import { installationRoutes } from "../../src/modules/system/Installations.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { domain } from "../fixtures/Applications.ts"
import { Postgres } from "../setup/Postgres.ts"

/** An owner whose last verification is an hour old, so lookups work and fresh-only changes do not. */
export const exerciseOwnerFailures = Effect.gen(function*() {
  const { runtime } = yield* Postgres
  const config = yield* serverConfig.pipe(
    Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, REVISION: "test-release" })))
  )
  const now = yield* Clock.currentTimeMillis

  const dashboard = dashboardRoutes(config)
  const installations = installationRoutes([])
  const api = HttpApi.make("workspace").add(system, dashboard.group, installations.group)
  const server = HttpRouter.serve(
    HttpApiBuilder.layer(api).pipe(
      Layer.provide([ownerRoutes(config), dashboard.layer, installations.layer]),
      Layer.provide([ownerSession([]), freshSignIn])
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provideMerge(runtime))

  yield* Effect.gen(function*() {
    const db = yield* Database
    const client = yield* HttpClient.HttpClient
    const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
    const token = randomUUID()
    const [family] = yield* db.insert(families).values({
      subject: randomUUID(),
      digest: randomUUID(),
      kind: "owner",
      verified: now - 3600000,
      expires: now + 600000
    }).returning()
    yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

    const headers = {
      host,
      origin: "https://console.example.test",
      cookie: appCookie("system") + "=" + token,
      "x-csrf": proof(token, "system")
    }
    const post = (path: string, body: object) =>
      client.execute(HttpClientRequest.post(path, { headers }).pipe(HttpClientRequest.bodyJsonUnsafe(body)))

    const unknown = yield* client.execute(HttpClientRequest.get("/system/applications/unknown", { headers }))
    assert.strictEqual(unknown.status, 404)
    assert.deepStrictEqual(yield* unknown.json, { _tag: "Missing" })

    for (const refused of [
      yield* post("/system/access/" + randomUUID(), { action: "reset" }),
      yield* post("/system/installations/" + randomUUID() + "/invite", {})
    ]) {
      assert.strictEqual(refused.status, 403)
      assert.deepStrictEqual(yield* refused.json, { _tag: "FreshSignInRequired" })
    }
  }).pipe(Effect.provide(server))
}).pipe(Effect.scoped)

import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { events, families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import type { DomainStatus } from "@envoyos/protocol/Domains"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, Effect, FileSystem, Layer } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { randomUUID } from "node:crypto"

import { consumeDomainProof } from "../../src/modules/system/DomainAccess.ts"
import { installationRoutes } from "../../src/modules/system/Installations.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

export const exerciseConfiguration = Effect.gen(function*() {
  const { runtime } = yield* Postgres
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped()
  const now = yield* Clock.currentTimeMillis

  yield* fs.makeDirectory(root + "/in")
  yield* fs.makeDirectory(root + "/out")
  yield* fs.writeFileString(root + "/out/key", secretHex())
  yield* fs.writeFileString(
    root + "/out/status.json",
    JSON.stringify({
      at: now,
      domain: "example.test",
      managed: [],
      capacity: 1,
      history: [],
      catalog: [],
      review: null,
      providers: { revision: 2, telegram: "environment", axiom: "environment", r2: "environment" }
    })
  )
  const { group, layer: routes } = installationRoutes([])
  const server = HttpRouter.serve(
    HttpApiBuilder.layer(HttpApi.make("workspace").add(group)).pipe(
      Layer.provide(routes),
      Layer.provide([ownerSession([]), freshSignIn])
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    // The agent directory replaces the runtime's settings, which have none.
    Layer.provide(configured({ OS_AGENT_DIR: root })),
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(runtime)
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

    const marker = secretHex()
    const edit = {
      action: "provider",
      mode: "apply",
      provider: "telegram",
      revision: 2,
      fields: { token: "123:" + marker }
    }
    const request = { action: "configuration", edit, approveRestart: true, operation: randomUUID() }
    const headers = {
      host,
      origin: "https://console.example.test",
      cookie: appCookie("system") + "=" + token,
      "x-csrf": proof(token, "system")
    }
    const path = "/system/application-host"
    const post = (route: string, body: object) =>
      client.execute(HttpClientRequest.post(path + route, { headers }).pipe(HttpClientRequest.bodyJsonUnsafe(body)))

    const stale = yield* post("", request)
    assert.strictEqual(stale.status, 403)
    assert.deepStrictEqual(yield* stale.json, { _tag: "FreshSignInRequired" })
    yield* db.update(families).set({ verified: now }).where(eq(families.id, family.id))

    const review = yield* post("/plan", edit)
    assert.strictEqual(review.status, 200)
    assert.notInclude(yield* review.text, marker)
    assert.strictEqual((yield* post("", { ...request, approveRestart: false })).status, 409)
    const accepted = yield* post("", request)
    assert.deepStrictEqual(yield* accepted.json, { id: request.operation })
    const status = yield* client.execute(HttpClientRequest.get(path, { headers }))
    assert.strictEqual(status.status, 200)
    assert.notInclude(yield* status.text, marker)
    assert.notInclude(yield* fs.readFileString(root + "/in/request"), marker)

    const rows = yield* db.select().from(events).where(eq(events.target, request.operation))
    assert.lengthOf(rows, 1)
    assert.notInclude(JSON.stringify(rows), marker)

    const operation = randomUUID()
    const address = {
      domain: "new.test",
      subdomain: true,
      wildcard: false,
      target: "edge.test",
      transport: "proxy" as const
    }
    const change: DomainStatus = {
      owner: OwnerId.make(family.subject),
      operation,
      revision: 3,
      stage: "ready",
      address,
      before: { ...address, domain: "example.test" },
      checked: now,
      expires: now + 60000,
      labels: ["tide"],
      message: "",
      automatic: false,
      approved: false,
      changes: [],
      switched: 0
    }
    const file = root + "/out/status.json"
    yield* fs.writeFileString(
      file,
      JSON.stringify({ ...JSON.parse(yield* fs.readFileString(file)), domainChange: change })
    )
    assert.strictEqual((yield* post("", { action: "domain", step: "activate", operation, revision: 3 })).status, 409)
    const issued = yield* post("/domain-link", { operation })
    const link = (yield* issued.json) as { host: string; proof: string }
    assert.strictEqual(link.host, "home.new.test")
    assert.notInclude(yield* fs.readFileString(file), link.proof)
    const consume = (domain: string, time = now) =>
      db.transaction((tx) =>
        consumeDomainProof(change, link.proof).pipe(asRequest({
          actor: undefined,
          tx,
          apps: [],
          origin: "https://" + domain,
          now: time,
          traceId: randomUUID()
        }))
      )
    yield* consume("console.new.test").pipe(expectFailure({ _tag: "Unauthorized" }))
    yield* consume(link.host, change.expires).pipe(expectFailure({ _tag: "Unauthorized" }))
    yield* consume(link.host)
    yield* consume(link.host).pipe(expectFailure({ _tag: "Unauthorized" }))

    yield* db.delete(families).where(eq(families.id, family.id))
    assert.strictEqual((yield* post("/plan", edit)).status, 401)
    assert.strictEqual((yield* post("", request)).status, 401)
  }).pipe(Effect.provide(server))
}).pipe(Effect.scoped, Effect.provide(NodeServices.layer))

/**
 * The owner's application host settings: provider secrets, restart approval and domain changes.
 */
import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, describe, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { events, families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import type { DomainStatus } from "@envoyos/protocol/Domains"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, Effect, FileSystem, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { randomUUID } from "node:crypto"

import { consumeDomainProof } from "../../src/modules/system/DomainAccess.ts"
import { installationRoutes } from "../../src/modules/system/Installations.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

const path = "/system/application-host"

const host = Effect.fnUntraced(function*(fs: FileSystem.FileSystem, root: string, now: number) {
  const db = yield* Database
  const client = yield* HttpClient.HttpClient
  const address = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
  const token = randomUUID()
  const [family] = yield* db.insert(families).values({
    subject: randomUUID(),
    digest: randomUUID(),
    kind: "owner",
    verified: now - 900000,
    expires: now + 600000
  }).returning()
  yield* db.insert(sessions).values({ host: address, app: "system", digest: sha256Base64Url(token), family: family.id })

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
    host: address,
    origin: "https://console.example.test",
    cookie: appCookie("system") + "=" + token,
    "x-csrf": proof(token, "system")
  }
  const post = (route: string, body: object) =>
    client.execute(HttpClientRequest.post(path + route, { headers }).pipe(HttpClientRequest.bodyJsonUnsafe(body)))
  const signIn = db.update(families).set({ verified: now }).where(eq(families.id, family.id))

  return { db, client, fs, root, now, family, marker, edit, request, headers, post, signIn }
})

type Host = Effect.Success<ReturnType<typeof host>>

/**
 * Runs `test` against the host routes, with an agent directory whose status reports `example.test` and an owner
 * session verified 15 minutes ago, which is too old for a sensitive request.
 */
const withHost = Effect.fnUntraced(
  function*<A, E, R>(test: (context: Host) => Effect.Effect<A, E, R>) {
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

    return yield* host(fs, root, now).pipe(Effect.flatMap(test), Effect.provide(server))
  },
  Effect.scoped,
  Effect.provide(NodeServices.layer)
)

// A domain move to `new.test` that is ready to switch, written into the agent's status.
const domainChange = Effect.fnUntraced(function*({ fs, root, now, family }: Host) {
  const address = {
    domain: "new.test",
    subdomain: true,
    wildcard: false,
    target: "edge.test",
    transport: "proxy" as const
  }
  const change: DomainStatus = {
    owner: OwnerId.make(family.subject),
    operation: randomUUID(),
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

  return { change, file }
})

const DomainLink = Schema.Struct({ host: Schema.String, proof: Schema.String })

layer(Postgres.layer, { timeout: "90 seconds" })("Application host configuration", (it) => {
  it.effect("asks an owner who signed in 15 minutes ago to confirm an erase but not a settings change", () =>
    withHost(({ post, request }) =>
      Effect.gen(function*() {
        const erase = yield* post("", {
          action: "purge",
          id: randomUUID(),
          slug: "tide",
          revision: 1,
          confirm: "tide"
        })

        assert.strictEqual(erase.status, 403)
        assert.deepStrictEqual(yield* erase.json, { _tag: "FreshSignInRequired" })
        assert.strictEqual((yield* post("", request)).status, 200)
      })
    ))

  it.effect("reviews a provider edit without echoing its secret", () =>
    withHost(({ post, edit, marker, signIn }) =>
      Effect.gen(function*() {
        yield* signIn

        const review = yield* post("/plan", edit)

        assert.strictEqual(review.status, 200)
        assert.notInclude(yield* review.text, marker)
      })
    ))

  it.effect("refuses a change that restarts the host without the owner's approval", () =>
    withHost(({ post, request, signIn }) =>
      Effect.gen(function*() {
        yield* signIn

        assert.strictEqual((yield* post("", { ...request, approveRestart: false })).status, 409)
      })
    ))

  it.effect("keeps an accepted secret out of the status, the agent request and the audit row", () =>
    withHost(({ db, client, fs, root, post, request, headers, marker, signIn }) =>
      Effect.gen(function*() {
        yield* signIn

        const accepted = yield* post("", request)

        assert.deepStrictEqual(yield* accepted.json, { id: request.operation })
        const status = yield* client.execute(HttpClientRequest.get(path, { headers }))
        assert.strictEqual(status.status, 200)
        assert.notInclude(yield* status.text, marker)
        assert.notInclude(yield* fs.readFileString(root + "/in/request"), marker)
        const rows = yield* db.select().from(events).where(eq(events.target, request.operation))
        assert.lengthOf(rows, 1)
        assert.notInclude(JSON.stringify(rows), marker)
      })
    ))

  it.effect("refuses every host request once the owner session is gone", () =>
    withHost(({ db, family, post, edit, request, signIn }) =>
      Effect.gen(function*() {
        yield* signIn

        yield* db.delete(families).where(eq(families.id, family.id))

        assert.strictEqual((yield* post("/plan", edit)).status, 401)
        assert.strictEqual((yield* post("", request)).status, 401)
      })
    ))

  describe("domain changes", () => {
    it.effect("refuse to activate before the owner proves control of the new domain", () =>
      withHost((context) =>
        Effect.gen(function*() {
          yield* context.signIn
          const { change } = yield* domainChange(context)

          const activate = { action: "domain", step: "activate", operation: change.operation, revision: 3 }
          assert.strictEqual((yield* context.post("", activate)).status, 409)
        })
      ))

    it.effect("issue a link to the new home host without storing its proof", () =>
      withHost((context) =>
        Effect.gen(function*() {
          yield* context.signIn
          const { change, file } = yield* domainChange(context)

          const issued = yield* context.post("/domain-link", { operation: change.operation })

          const link = yield* Schema.decodeUnknownEffect(DomainLink)(yield* issued.json)
          assert.strictEqual(link.host, "home.new.test")
          assert.notInclude(yield* context.fs.readFileString(file), link.proof)
        })
      ))

    it.effect("accept a proof once, only on the new home host and before it expires", () =>
      withHost((context) =>
        Effect.gen(function*() {
          yield* context.signIn
          const { change } = yield* domainChange(context)
          const issued = yield* context.post("/domain-link", { operation: change.operation })
          const link = yield* Schema.decodeUnknownEffect(DomainLink)(yield* issued.json)
          const consume = (domain: string, time = context.now) =>
            context.db.transaction((tx) =>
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
        })
      ))
  })
})

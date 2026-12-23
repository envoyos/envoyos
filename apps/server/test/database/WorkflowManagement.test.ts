/**
 * The owner's HTTP route for listing durable runs, reading their journal and resolving them.
 */
import { NodeHttpServer } from "@effect/platform-node"
import { assert, describe, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { RunId } from "@envoyos/sdk/Identifiers"
import { expireSteps } from "@envoyos/workflows/Retention"
import { submit } from "@envoyos/workflows/Runs"
import { runs, steps } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { randomUUID } from "node:crypto"

import { management } from "../../src/modules/workflows/Http.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { apps, echo, enrollment } from "../fixtures/DurableRuns.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Run management route", (it) => {
  describe("run management route", () => {
    const { group, layer: routes } = management()
    const server = HttpRouter.serve(
      HttpApiBuilder.layer(HttpApi.make("workspace").add(group)).pipe(
        Layer.provide(routes),
        Layer.provide([ownerSession(apps), freshSignIn])
      ),
      { disableListenLog: true, disableLogger: true }
    ).pipe(Layer.provideMerge(NodeHttpServer.layerTest))
    const withServer = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      Effect.flatMap(Postgres, ({ runtime }) => effect.pipe(Effect.provide(server.pipe(Layer.provideMerge(runtime)))))

    // A journaled run held on an uncertain external step, last updated 31 days ago, and owner sessions to manage it.
    const held = Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const client = yield* HttpClient.HttpClient
      const now = yield* Clock.currentTimeMillis
      const id = RunId.make(randomUUID())
      const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
      const makeCookie = Effect.fnUntraced(function*(verified: number) {
        const token = randomUUID()
        const [family] = yield* db.insert(families).values({
          subject: account,
          digest: randomUUID(),
          kind: "owner",
          verified,
          expires: now + 600000
        }).returning()
        yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

        return {
          host,
          origin: "https://console.example.test",
          cookie: appCookie("system") + "=" + token,
          "x-csrf": proof(token, "system")
        }
      })
      const stale = yield* makeCookie(now - 300000)
      const fresh = yield* makeCookie(now)
      yield* db.insert(runs).values({
        id,
        principal: account,
        app: randomUUID(),
        job: "notes.send",
        journaled: true,
        key: "sample",
        digest: "private",
        input: {},
        status: "reconciling",
        failure: "EffectUncertain",
        created: 10,
        updated: now - 31 * 86400000,
        deadline: now + 600000,
        due: 10
      })
      yield* db.insert(steps).values({
        run: id,
        name: "deliver",
        mode: "external",
        generation: 1,
        digest: "private",
        attempts: 1,
        state: "uncertain",
        updated: 12,
        result: "private"
      })
      const path = "/system/runs/" + id
      const decide = (headers: Record<string, string>, generation = 1) =>
        client.execute(
          HttpClientRequest.post(path + "/resolve", { headers }).pipe(
            HttpClientRequest.bodyJsonUnsafe({ decision: "cancel", generation })
          )
        )

      return { db, account, client, now, id, host, stale, fresh, path, decide }
    })

    it.effect("requires a fresh sign-in, a session and a CSRF proof to resolve a run", () =>
      withServer(Effect.gen(function*() {
        const { host, stale, fresh, decide } = yield* held

        const staleReply = yield* decide(stale)

        assert.deepEqual(yield* staleReply.json, { _tag: "FreshSignInRequired" })
        assert.strictEqual(staleReply.status, 403)
        assert.strictEqual((yield* decide({ host })).status, 401)
        assert.strictEqual((yield* decide({ ...fresh, "x-csrf": "invalid" })).status, 401)
      })))

    it.effect("shows journal step metadata without inputs or results, even past step retention", () =>
      withServer(Effect.gen(function*() {
        const { client, now, fresh, path } = yield* held

        // A run still waiting for the owner keeps its steps.
        yield* expireSteps(now - 30 * 86400000, 100)
        const journal = yield* client.execute(HttpClientRequest.get(path + "/journal", { headers: fresh }))

        assert.strictEqual(journal.status, 200)
        assert.deepStrictEqual(yield* journal.json, {
          generation: 1,
          status: "reconciling",
          journaled: true,
          nextRetry: null,
          canResume: false,
          canCancel: true,
          steps: [{ name: "deliver", mode: "external", state: "uncertain", attempts: 1, updated: 12, due: null }]
        })
      })))

    it.effect("names the app that called a run, and keeps the caller after that app is removed", () =>
      withServer(Effect.gen(function*() {
        const { db, client, fresh, id, path } = yield* held
        const { installation } = yield* seedInstallation({ slug: "planner", name: "Planner" })
        const proof = (caller: string) => ({
          _tag: "AppCallProof",
          caller,
          link: randomUUID(),
          linkRevision: 1,
          operation: { name: "lookup", version: 1 },
          write: false,
          chain: [caller]
        })
        const read = Effect.flatMap(
          client.execute(HttpClientRequest.get(path, { headers: fresh })),
          (response) => response.json
        )

        yield* db.update(runs).set({ checkpoint: proof(installation.id) }).where(eq(runs.id, id))
        assert.containsSubset(yield* read, {
          caller: { installation: installation.id, app: installation.slug, name: "Planner" }
        })

        const removed = randomUUID()
        yield* db.update(runs).set({ checkpoint: proof(removed) }).where(eq(runs.id, id))
        assert.containsSubset(yield* read, { caller: { installation: removed, app: null, name: null } })
      })))

    it.effect("lists only the runs of the requested app", () =>
      withServer(Effect.gen(function*() {
        const { account, client, fresh } = yield* held
        const notes = yield* submit({ ...echo(account), app: "notes" })

        const listed = yield* client.execute(HttpClientRequest.get("/system/runs?app=notes", { headers: fresh }))

        const page = yield* Schema.decodeUnknownEffect(
          Schema.Struct({
            items: Schema.Array(Schema.Struct({ id: Schema.String })),
            next: Schema.NullOr(Schema.String)
          })
        )(yield* listed.json)
        assert.deepStrictEqual(page.items.map((run) => run.id), [notes.id])
      })))

    it.effect("lists Core's jobs and each active app's declared jobs, and reads one by app and name", () =>
      withServer(Effect.gen(function*() {
        const { client, fresh } = yield* held
        const sync = {
          name: "planner.sync",
          version: 3,
          input: { type: "object" },
          output: { type: "object" },
          timeout: 60000,
          attempts: 2,
          concurrency: 4
        }
        const { installation } = yield* seedInstallation({ slug: "planner", manifest: { jobs: [sync] } })
        const read = (path: string) =>
          Effect.flatMap(client.execute(HttpClientRequest.get(path, { headers: fresh })), (response) => response.json)
        const listed = {
          app: installation.id,
          name: "planner.sync",
          scope: "app",
          version: 3,
          group: installation.slug,
          concurrency: 4,
          timeout: 60000,
          priority: 2,
          attempts: 2
        }

        const jobs = yield* Schema.decodeUnknownEffect(
          Schema.Array(Schema.Struct({ app: Schema.String, name: Schema.String }))
        )(yield* read("/system/jobs"))

        assert.deepInclude(jobs, { app: "system", name: "search.repair" })
        assert.deepInclude(jobs, { app: installation.id, name: "planner.sync" })
        assert.deepStrictEqual(yield* read("/system/jobs/" + installation.id + "/planner.sync"), listed)
        assert.deepStrictEqual(yield* read("/system/jobs/system/planner.sync"), { _tag: "Missing" })
      })))

    it.effect("pages the unfinished runs past newer finished ones", () =>
      withServer(Effect.gen(function*() {
        const { db, account, client, fresh } = yield* held
        const app = randomUUID()
        const row = (index: number, status: "waiting_capacity" | "completed") => ({
          principal: account,
          app,
          job: "notes.sync",
          key: "key-" + index,
          digest: "digest",
          input: {},
          status,
          created: 1000 + index,
          updated: 1000 + index,
          deadline: Number.MAX_SAFE_INTEGER,
          due: 1000 + index
        })
        const read = (query: string) =>
          Effect.flatMap(
            client.execute(HttpClientRequest.get("/system/runs?app=" + app + query, { headers: fresh })),
            (response) =>
              Effect.flatMap(
                response.json,
                Schema.decodeUnknownEffect(Schema.Struct({
                  items: Schema.Array(Schema.Struct({ status: Schema.String })),
                  next: Schema.NullOr(Schema.String)
                }))
              )
          )

        yield* db.insert(runs).values([
          ...Array.from({ length: 150 }, (_, index) => row(index, "waiting_capacity")),
          ...Array.from({ length: 120 }, (_, index) => row(150 + index, "completed"))
        ])
        const first = yield* read("&status=unfinished")
        const second = yield* read("&status=unfinished&before=" + first.next)

        assert.lengthOf(first.items, 100)
        assert.isNotNull(first.next)
        assert.lengthOf(second.items, 50)
        assert.isNull(second.next)
        assert.isTrue([...first.items, ...second.items].every((run) => run.status === "waiting_capacity"))
      })))

    it.effect("accepts one owner decision for the current generation", () =>
      withServer(Effect.gen(function*() {
        const { fresh, decide } = yield* held

        assert.strictEqual((yield* decide(fresh, 2)).status, 409)
        assert.strictEqual((yield* decide(fresh)).status, 200)
        assert.strictEqual((yield* decide(fresh)).status, 409)
      })))

    it.effect("expires a resolved run's steps once its last update is past retention", () =>
      withServer(Effect.gen(function*() {
        const { db, now, id, fresh, decide } = yield* held
        yield* decide(fresh)

        yield* db.update(runs).set({ updated: now - 31 * 86400000 }).where(eq(runs.id, id))
        yield* expireSteps(now - 30 * 86400000, 100)

        assert.isEmpty(yield* db.select().from(steps).where(eq(steps.run, id)))
      })))
  })
})

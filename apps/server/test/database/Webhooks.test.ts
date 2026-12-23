import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { secretHex } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { inspect, list } from "@envoyos/events/History"
import { publish } from "@envoyos/events/Outbox"
import { deliveries } from "@envoyos/events/Schema"
import { Credentials } from "@envoyos/identity/Credentials"
import { connectToken } from "@envoyos/integrations/connections/Token"
import { connections } from "@envoyos/integrations/Schema"
import * as Endpoints from "@envoyos/integrations/webhooks/Endpoints"
import { deliver, enqueue } from "@envoyos/integrations/webhooks/Outgoing"
import { deliveries as outgoing, endpoints as hooks } from "@envoyos/integrations/webhooks/Schema"
import type { Dispatch, Response } from "@envoyos/integrations/webhooks/Transport"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, sql } from "drizzle-orm"
import { ByteSize, Clock, ConfigProvider, Deferred, Effect, Fiber, FileSystem, Layer, Redacted } from "effect"
import { FetchHttpClient, HttpBody, HttpClient, HttpIncomingMessage, HttpRouter } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { createHmac, randomBytes, randomUUID } from "node:crypto"

import { webhookRelayRoutes, webhookRoutes } from "../../src/modules/webhooks/Http.ts"
import { signedRelay } from "../../src/platform/http/security/Relay.ts"
import { ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { eventually } from "../fixtures/Eventually.ts"
import { providerReceiver } from "../fixtures/IntegrationProviders.ts"
import { asMigrator } from "../fixtures/Migrator.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

const actor = { id: OwnerId.make(randomUUID()), kind: "owner", fresh: true } as const

const target = "https://relay.example.test/notify"

const secrets = Credentials.layer.pipe(Layer.provide([
  FetchHttpClient.layer,
  ConfigProvider.layer(ConfigProvider.fromUnknown({ VAULT_FILE: "key" })),
  FileSystem.layerNoop({
    readFileString: () => Effect.succeed(JSON.stringify({
      current: "current",
      keys: { current: secretHex() }
    }))
  })
]))

const call = (tx: Transaction) => ({
  tx,
  actor,
  apps: ["alpha"],
  origin: "local",
  now: Date.UTC(2026, 0, 1),
  traceId: randomUUID()
})

const key = () => "whsec_" + randomBytes(32).toString("base64")

const sign = (secret: string, id: string, time: string, body: string | Buffer) =>
  "v1," +
  createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(id + "." + time + ".").update(body).digest(
    "base64"
  )

const owner = webhookRoutes(["alpha"])
const relay = webhookRelayRoutes(["alpha"])

const server = HttpRouter.serve(
  HttpApiBuilder.layer(HttpApi.make("workspace").add(owner.group, relay.group)).pipe(
    Layer.provide([owner.layer, relay.layer]),
    Layer.provide([ownerSession(["alpha"]), signedRelay])
  ),
  { disableListenLog: true, disableLogger: true }
).pipe(
  // Ingress gives anonymous bodies a 64 KiB read limit; the route must answer 413 when a read passes it.
  Layer.provide(Layer.succeed(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(64 * 1024))),
  Layer.provideMerge(NodeHttpServer.layerTest)
)

// An event fans out to every enabled endpoint, and a delivery pass sends the oldest due delivery of any of them, so
// each outgoing case disables the endpoints and drops the deliveries another case left.
const undelivered = asMigrator(Effect.gen(function*() {
  const db = yield* Database

  yield* db.delete(outgoing)
  yield* db.update(hooks).set({ enabled: false })
}))

layer(Postgres.layer, { timeout: "90 seconds" })("Webhooks", (it) => {
  it.effect("commits one signed relay event per account and rejects changed bytes and disconnected senders", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2026, 0, 1))

      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const credentials = yield* Credentials
        const client = yield* HttpClient.HttpClient

        const register = Effect.fnUntraced(function*() {
          const secret = key()

          return yield* db.transaction((tx) => Effect.gen(function*() {
            const credential = yield* credentials.store("integrations", "oauth", Redacted.make(randomUUID())).pipe(
              asRequest(call(tx))
            )
            const [account] = yield* tx.insert(connections).values({
              owner: actor.id,
              provider: "google",
              origin: "https://accounts.google.com",
              subject: randomUUID(),
              label: "Personal",
              scopes: [],
              credential
            }).returning()

            const endpoint = yield* Endpoints.create({
              direction: "incoming",
              connection: account.id,
              label: "Calendar",
              events: ["calendar.changed"],
              key: Redacted.make(secret)
            }).pipe(asRequest(call(tx)))

            return { endpoint: endpoint.id, secret, connection: account.id }
          }))
        })

        // Other cases commit relay events of their own, so count only the ones this case adds.
        const earlier = new Set((yield* list({ name: "webhook.received" })).map((fact) => fact.id))
        const first = yield* register()
        const second = yield* register()
        const id = randomUUID()
        const timestamp = String(Math.floor((yield* Clock.currentTimeMillis) / 1000))
        const body = "{ \"type\": \"calendar.changed\", \"data\": { \"private\": \"demo\" } }"

        const post = (
          registration: typeof first,
          content = body,
          reference: string = id,
          browser: Record<string, string> = {}
        ) =>
          client.post("/webhooks/google/" + registration.endpoint, {
            headers: {
              ...browser,
              "webhook-id": reference,
              "webhook-timestamp": timestamp,
              "webhook-signature": sign(registration.secret, reference, timestamp, body)
            },
            body: HttpBody.text(content, "application/json")
          })

        const oversized = yield* post(first, body.padEnd(65537))

        assert.strictEqual(oversized.status, 413)
        assert.include(yield* oversized.json, { _tag: "PayloadTooLarge" })

        const withCookie = yield* post(first, body, randomUUID(), { cookie: "__Host-system=session" })

        assert.strictEqual(withCookie.status, 403)
        assert.include(yield* withCookie.json, { _tag: "Forbidden" })

        const retries = yield* Effect.all([post(first), post(first)], { concurrency: 2 })

        assert.deepEqual(retries.map((response) => response.status), [200, 200])
        assert.strictEqual((yield* post(first, body + " ")).status, 401)
        assert.strictEqual((yield* post(second)).status, 200)

        yield* db.update(connections).set({ state: "disconnected" }).where(eq(connections.id, first.connection))

        assert.strictEqual((yield* post(first, body, randomUUID())).status, 401)

        yield* TestClock.adjust("6 minutes")

        assert.strictEqual((yield* post(second, body, randomUUID())).status, 401)

        const facts = (yield* list({ name: "webhook.received" })).filter((fact) => !earlier.has(fact.id))

        assert.lengthOf(facts, 2)

        const history = yield* db.transaction((tx) => Endpoints.history(first.endpoint).pipe(asRequest(call(tx))))

        assert.strictEqual(history.incoming[0].kind, "calendar.changed")
        assert.notInclude(JSON.stringify([facts, history]), "private")
      }).pipe(Effect.provide(server), Effect.provide([runtime, secrets]))
    }))

  it.effect("accepts relays for an endpoint after its account reconnects", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2026, 0, 1))

      const { runtime } = yield* Postgres
      const { owner, key: token, origin, services } = yield* providerReceiver("https://api.os.localhost/callback")

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const secret = key()
        const account = { origin, label: "Metrics", key: Redacted.make(token) }
        // The test server's client only reaches the routes. The provider fixture needs a plain one.
        const connect = (input: Parameters<typeof connectToken>[1]) =>
          connectToken(owner, input).pipe(Effect.provide(FetchHttpClient.layer))
        const connection = yield* connect(account)
        const endpoint = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const now = yield* Clock.currentTimeMillis
            const actor = { id: owner.owner, kind: "owner", fresh: true } as const
            const context = { tx, actor, apps: owner.apps, origin: "local", now, traceId: randomUUID() }

            return yield* Endpoints.create({
              direction: "incoming",
              connection: connection.id,
              label: "Metrics",
              events: ["calendar.changed"],
              key: Redacted.make(secret)
            }).pipe(asRequest(context))
          })
        )

        yield* connect({ ...account, reconnect: connection.id })

        const id = randomUUID()
        const timestamp = String(Math.floor((yield* Clock.currentTimeMillis) / 1000))
        const body = "{ \"type\": \"calendar.changed\", \"data\": {} }"
        const relay = yield* client.post("/webhooks/posthog/" + endpoint.id, {
          headers: {
            "webhook-id": id,
            "webhook-timestamp": timestamp,
            "webhook-signature": sign(secret, id, timestamp, body)
          },
          body: HttpBody.text(body, "application/json")
        })

        assert.strictEqual(relay.status, 200)
      }).pipe(Effect.provide(server), Effect.provide([runtime, services]))
    }))

  it.effect("keeps one delivery ID across retries and key rotation and fences ambiguous writes", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2026, 0, 1))

      const { runtime } = yield* Postgres

      yield* undelivered
      yield* Effect.gen(function*() {
        const db = yield* Database
        const first = key()
        const second = key()
        const registration = {
          direction: "outgoing",
          destination: target,
          app: "alpha",
          events: ["settings.updated"],
          key: Redacted.make(first),
          label: "View"
        } as const

        const rejected = yield* Effect.flip(
          db.transaction((tx) =>
            Endpoints.create({ ...registration, destination: target + "/unapproved" }).pipe(asRequest(call(tx)))
          )
        )

        assert.instanceOf(rejected, Endpoints.WebhookError)

        const endpoint = yield* db.transaction((tx) => Endpoints.create(registration).pipe(asRequest(call(tx))))
        const history = db.transaction((tx) => Endpoints.history(endpoint.id).pipe(asRequest(call(tx))))

        const push = Effect.fnUntraced(function*() {
          const id = yield* db.transaction((tx) =>
            publish(tx, { app: "alpha", name: "settings.updated", id: "timezone" })
          )
          const event = yield* inspect(id)
          const scheduled = yield* db.select().from(deliveries).where(
            and(eq(deliveries.event, id), eq(deliveries.subscriber, "webhooks"))
          )
          assert.lengthOf(scheduled, 1)

          yield* db.transaction((tx) => enqueue(tx, event))
          yield* db.transaction((tx) => enqueue(tx, event))
        })

        yield* push()

        const seen: Array<string> = []
        const receiver = (request: Dispatch) => Effect.sync((): Response => {
          const headers = request.headers
          const id = headers["webhook-id"]
          const version = headers["webhook-key-version"]

          assert.strictEqual(
            headers["webhook-signature"],
            sign(version === "1" ? first : second, id, headers["webhook-timestamp"], request.body)
          )
          assert.strictEqual(request.url.href, target)
          seen.push(id)

          return { status: seen.length === 1 ? 503 : 202, retryAfter: "60" }
        })

        yield* deliver(receiver, ["alpha"])
        yield* db.transaction((tx) =>
          Endpoints.change(endpoint.id, { key: Redacted.make(second) }).pipe(asRequest(call(tx)))
        )

        const reviewed = yield* Effect.flip(
          db.transaction((tx) =>
            Endpoints.change(endpoint.id, { enabled: false, version: 1 }).pipe(asRequest(call(tx)))
          )
        )

        assert.deepInclude(reviewed, { _tag: "WebhookError", reason: "Conflict" })

        yield* TestClock.adjust("59 seconds")
        yield* deliver(receiver, ["alpha"])

        assert.lengthOf(seen, 1)

        yield* TestClock.adjust("1 second")
        yield* Effect.all([deliver(receiver, ["alpha"]), deliver(receiver, ["alpha"])], { concurrency: 2 })

        assert.deepEqual(seen, [seen[0], seen[0]])

        const result = yield* history

        assert.strictEqual(result.outgoing[0].state, "accepted")
        assert.deepEqual(result.attempts.map((attempt) => attempt.version), [2, 1])

        yield* push()
        yield* deliver(() => Effect.succeed({ failure: "Connect" }), ["alpha"])

        assert.strictEqual((yield* history).outgoing[0].state, "retry")

        yield* TestClock.adjust("6 seconds")
        yield* deliver(() => Effect.succeed({ failure: "Uncertain" }), ["alpha"])

        const current = (yield* history).outgoing[0]
        assert.strictEqual(current.state, "unknown")

        const retry = yield* Effect.flip(
          db.transaction((tx) => Endpoints.replay(current.id, "retry").pipe(asRequest(call(tx))))
        )

        assert.instanceOf(retry, Endpoints.WebhookError)

        const stale = db.transaction((tx) =>
          Endpoints.replay(current.id, "absent").pipe(asRequest({ ...call(tx), apps: [] }))
        )

        assert.strictEqual((yield* Effect.flip(stale))._tag, "Forbidden")

        yield* db.transaction((tx) => Endpoints.replay(current.id, "confirmed").pipe(asRequest(call(tx))))
        yield* deliver(receiver, ["alpha"])

        assert.lengthOf(seen, 2)

        yield* push()
        yield* push()
        yield* deliver(receiver, ["alpha"], 1)

        assert.lengthOf(seen, 3)

        yield* deliver(receiver, ["alpha"], 1)

        assert.lengthOf(seen, 4)
        assert.notStrictEqual(seen[2], seen[3])
      }).pipe(
        Effect.provide([runtime, secrets, configured({ WEBHOOK_DESTINATIONS: target })])
      )
    }))

  it.effect("retries a failing destination for about sixteen hours and honours a bounded Retry-After", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2026, 0, 1))

      const { runtime } = yield* Postgres

      yield* undelivered
      yield* Effect.gen(function*() {
        const db = yield* Database
        const endpoint = yield* db.transaction((tx) =>
          Endpoints.create({
            direction: "outgoing",
            destination: target,
            app: "alpha",
            events: ["settings.updated"],
            key: Redacted.make(key()),
            label: "Retries"
          }).pipe(asRequest(call(tx)))
        )
        const push = Effect.fnUntraced(function*() {
          const id = yield* db.transaction((tx) =>
            publish(tx, { app: "alpha", name: "settings.updated", id: randomUUID() })
          )
          const event = yield* inspect(id)

          yield* db.transaction((tx) => enqueue(tx, event))

          const [delivery] = yield* db.select().from(outgoing).where(
            and(eq(outgoing.event, id), eq(outgoing.endpoint, endpoint.id))
          )

          return delivery.id
        })
        const read = (id: string) =>
          db.select().from(outgoing).where(eq(outgoing.id, id)).pipe(Effect.map((rows) => rows[0]))
        const answer = (status: number, retryAfter?: string) => () => Effect.succeed({ status, retryAfter })

        const failing = yield* push()

        for (let attempt = 1; attempt <= 10; attempt++) {
          yield* deliver(answer(503), ["alpha"])

          const delivery = yield* read(failing)

          assert.strictEqual(delivery.state, attempt < 10 ? "retry" : "failed", "attempt " + attempt)
          assert.strictEqual(delivery.failures, attempt)

          if (attempt < 10) yield* TestClock.setTime(delivery.due)
        }

        const limited = yield* push()
        const now = yield* Clock.currentTimeMillis

        yield* deliver(answer(429, "999999999"), ["alpha"])

        const parked = yield* read(limited)

        assert.strictEqual(parked.state, "retry")
        assert.isAtMost(parked.due, now + 8 * 3600000)
        assert.isAtLeast(parked.due, now + 5000)

        yield* TestClock.setTime(parked.due)
        yield* deliver(answer(202), ["alpha"])

        const restarting = yield* push()
        const outage = (yield* Clock.currentTimeMillis) + 10 * 60000

        for (let pass = 0; pass < 20; pass++) {
          yield* deliver(answer((yield* Clock.currentTimeMillis) < outage ? 503 : 200), ["alpha"])

          const delivery = yield* read(restarting)

          if (delivery.state !== "retry") break

          yield* TestClock.setTime(delivery.due)
        }

        assert.strictEqual((yield* read(restarting)).state, "accepted")

        // A worker that waits past its claim's lease puts the delivery back without counting a failure.
        const delayed = yield* push()
        const locked = yield* Deferred.make<void>()
        const release = yield* Deferred.make<void>()
        const holder = yield* Effect.forkChild(db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.select().from(hooks).where(eq(hooks.id, endpoint.id)).for("update")
            yield* Deferred.succeed(locked, undefined)
            yield* Deferred.await(release)
          })
        ))

        yield* Deferred.await(locked)

        const sending = yield* Effect.forkChild(deliver(answer(202), ["alpha"]))

        // The sender reads the time after it gets the endpoint lock, so move the clock only once it waits there.
        yield* eventually(
          Effect.map(
            db.execute<{ waiting: number }>(sql`select count(*)::int as waiting from pg_stat_activity
              where datname = current_database() and wait_event_type = 'Lock'`),
            ({ rows: [{ waiting }] }) => waiting > 0
          )
        )
        yield* TestClock.adjust("16 seconds")
        yield* Deferred.succeed(release, undefined)
        yield* Fiber.join(holder)
        yield* Fiber.join(sending)

        assert.include(yield* read(delayed), { state: "retry", failures: 0, due: yield* Clock.currentTimeMillis })
      }).pipe(
        Effect.provide([runtime, secrets, configured({ WEBHOOK_DESTINATIONS: target })])
      )
    }))
})

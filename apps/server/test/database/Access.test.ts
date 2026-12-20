import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import { outbox } from "@envoyos/events/Schema"
import { access } from "@envoyos/identity/access/index"
import { guests } from "@envoyos/identity/access/Schema"
import type { Actor } from "@envoyos/identity/Contract"
import { events, families } from "@envoyos/identity/Schema"
import { beginFlow, exchange, issueCode, login, resolve } from "@envoyos/identity/Sessions"
import { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, like, sql } from "drizzle-orm"
import { ConfigProvider, Deferred, Effect, Fiber, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { authorize } from "../../src/modules/fixtures/Authority.ts"
import { demoRecords, resetDemo } from "../../src/modules/fixtures/Demo.ts"
import { admissionLayer } from "../../src/platform/ratelimit/Admission.ts"
import { limits } from "../../src/platform/ratelimit/Schema.ts"
import { RateClient, retryAfter } from "../../src/platform/ratelimit/Sensitive.ts"
import { Postgres } from "../setup/Postgres.ts"

const owner = { id: OwnerId.make(randomUUID()), kind: "owner", fresh: true } as const
const guest = { id: PrincipalId.make(randomUUID()), kind: "guest", fresh: true } as const
const call = (tx: Transaction, actor: Actor | undefined, now: number) => ({
  tx,
  actor,
  now,
  traceId: randomUUID(),
  origin: "https://os.localhost",
  apps: ["alpha", "beta"]
})

const command = (db: Database["Service"]) => (actor: Actor | undefined, op: string, input: unknown, now = 0) =>
  db.transaction((tx) => Effect.gen(function*() {
    const current = call(tx, actor, now)
    if (op === "demo") return yield* demoRecords(current, input)
    if (op === "reset") return yield* resetDemo(current, input)
    return yield* access(current, op, input)
  }))

const paired = Schema.decodeUnknownEffect(
  Schema.Struct({ id: Schema.String, code: Schema.String, poll: Schema.String })
)
const issued = Schema.decodeUnknownEffect(Schema.Struct({ token: Schema.String }))
const invited = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String, invitation: Schema.String }))

layer(Postgres.layer, { timeout: "90 seconds" })("Delegated access", (it) => {
  it.effect("binds an installed code to its verifier, revision, callback and parent session", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const key = "installed:" + randomUUID() + ":1"
        const host = "https://journal.example.org"
        const callback = host + "/auth/callback"
        const verifier = opaqueToken()
        const { state, code, parent } = yield* db.transaction((tx) => Effect.gen(function*() {
          const c = call(tx, owner, 0)
          const parent = yield* login(c, owner, undefined)
          const family = yield* resolve(c, parent)
          assert.isDefined(family)
          assert.isUndefined(yield* resolve(c, parent, key))
          const { state } = yield* beginFlow(c, key, callback, sha256Base64Url(verifier))
          const { location } = yield* issueCode(c, state, family.id)
          const code = new URL(location).searchParams.get("code") ?? ""
          assert.isNotEmpty(code)
          return { state, code, parent }
        }))
        const redeem = (secret = verifier, app = key, target = callback, now = 1) =>
          db.transaction((tx) => exchange(call(tx, undefined, now), app, host, target, state, code, secret))
        assert.strictEqual((yield* Effect.flip(redeem(opaqueToken())))._tag, "Unauthorized")
        assert.strictEqual((yield* Effect.flip(redeem(verifier, key + "2")))._tag, "Unauthorized")
        assert.strictEqual((yield* Effect.flip(redeem(verifier, key, callback + "/other")))._tag, "Unauthorized")
        assert.strictEqual((yield* Effect.flip(redeem(verifier, key, callback, 60000)))._tag, "Unauthorized")
        const { token } = yield* redeem()
        assert.strictEqual((yield* Effect.flip(redeem()))._tag, "Unauthorized")
        yield* db.transaction((tx) => Effect.gen(function*() {
          const c = call(tx, undefined, 2)
          assert.deepStrictEqual((yield* resolve(c, token, key, host))?.actor, owner)
          assert.isUndefined(yield* resolve(c, token, key, "https://other.example.org"))
          assert.isUndefined(yield* resolve(c, token, key + "2", host))
          yield* login(c, owner, parent)
          assert.isUndefined(yield* resolve(c, token, key, host))
        }))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("resolves a guest session while another transaction holds its family and guest rows", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const visitor = { id: PrincipalId.make(randomUUID()), kind: "guest", fresh: true } as const
        yield* db.insert(guests).values({ id: visitor.id })
        const token = yield* db.transaction((tx) => login(call(tx, visitor, 0), visitor, undefined))

        const held = yield* Deferred.make<void>()
        const release = yield* Deferred.make<void>()
        const holder = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.select().from(families).where(eq(families.subject, visitor.id)).for("update")
            yield* tx.select().from(guests).where(eq(guests.id, visitor.id)).for("update")
            yield* Deferred.succeed(held, undefined)
            yield* Deferred.await(release)
          })
        ).pipe(Effect.forkChild)
        yield* Deferred.await(held)

        // A locking read would wait for the holder and fail here instead of hanging the test.
        const resolved = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.execute(sql`set local lock_timeout = '500ms'`)
            return yield* resolve(call(tx, undefined, 1), token)
          })
        )
        yield* Deferred.succeed(release, undefined)
        yield* Fiber.join(holder)

        assert.deepStrictEqual(resolved?.actor, visitor)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("shares the pairing budget across concurrent attempts and retains it across pool restarts", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const results = yield* Effect.forEach(
        Array.from({ length: 32 }, (_, i) => i),
        (i) => retryAfter(i % 2 ? "pair" : "approve"),
        { concurrency: 8 }
      ).pipe(Effect.provide(runtime))
      assert.lengthOf(results.filter((seconds) => seconds === 0), 30)
      assert.isAbove(yield* retryAfter("inspect").pipe(Effect.provide(runtime)), 0)
      assert.strictEqual(
        yield* retryAfter("inspect").pipe(
          Effect.provideService(RateClient, "another-client"),
          Effect.provide(runtime)
        ),
        0
      )
      assert.strictEqual(yield* retryAfter("poll").pipe(Effect.provide(runtime)), 0)
    }))

  it.effect("writes only the client row for each postgres HTTP admission", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const admit = yield* admissionLayer(false).pipe(
        Effect.provide([
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({ RATE_LIMIT_PROVIDER: "postgres", RATE_LIMIT_READ_RPM: "5" })
          ),
          NodeServices.layer
        ])
      )

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = randomUUID()
        const delays = yield* Effect.forEach(
          Array.from({ length: 10 }),
          () => admit("GET", "/system/status", 0, client)
        )
        const buckets = yield* db.select({ bucket: limits.bucket }).from(limits).where(like(limits.bucket, "http:%"))

        assert.lengthOf(delays.filter((seconds) => seconds === 0), 5)
        assert.deepStrictEqual(buckets, [{ bucket: "http:read:" + client }])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("issues an approved token only once and narrows each request to its grant", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres

    yield* Effect.gen(function*() {
      const db = yield* Database
      const run = command(db)
      const resource = randomUUID()
      const reader = { kind: "agent", label: "reader", app: "alpha", actions: ["read"], resource }
      const pair = yield* run(undefined, "pair", reader).pipe(Effect.flatMap(paired))

      assert.deepStrictEqual<unknown>(yield* run(undefined, "poll", pair), { id: pair.id, status: "pending" })
      assert.strictEqual((yield* Effect.flip(run(guest, "approve", pair)))._tag, "Forbidden")
      yield* run(owner, "approve", pair)
      const { token } = yield* run(undefined, "poll", pair).pipe(Effect.flatMap(issued))
      assert.strictEqual((yield* Effect.flip(run(undefined, "poll", pair)))._tag, "Missing")

      const use = (key: string, app: string, action: string, id: string) =>
        db.transaction((tx) => authorize(call(tx, undefined, 1), key, app, action, id))

      assert.strictEqual(yield* use(token, "alpha", "read", resource), "agent/" + pair.id)
      assert.strictEqual((yield* Effect.flip(use(token, "alpha", "read", randomUUID())))._tag, "Forbidden")
      assert.strictEqual((yield* Effect.flip(use(token, "beta", "read", resource)))._tag, "Unauthorized")
      assert.strictEqual((yield* Effect.flip(use(token, "alpha", "create", resource)))._tag, "Forbidden")

      const rotated = yield* run(owner, "rotate", pair).pipe(Effect.flatMap(issued))
      assert.strictEqual((yield* Effect.flip(use(token, "alpha", "read", resource)))._tag, "Unauthorized")
      assert.strictEqual(yield* use(rotated.token, "alpha", "read", resource), "agent/" + pair.id)

      yield* run(owner, "revoke", pair)
      assert.deepStrictEqual<unknown>(yield* run(owner, "revoke", pair), { id: pair.id })
      assert.strictEqual(
        (yield* Effect.flip(run({ ...owner, id: OwnerId.make(randomUUID()) }, "revoke", pair)))._tag,
        "Missing"
      )

      const revocations = yield* db.select({ id: events.id }).from(events).where(and(
        eq(events.action, "device.revoke"),
        eq(events.target, pair.id)
      ))

      assert.lengthOf(revocations, 1)
      assert.strictEqual((yield* Effect.flip(use(rotated.token, "alpha", "read", resource)))._tag, "Unauthorized")

      const late = yield* run(undefined, "pair", reader)
      assert.strictEqual((yield* Effect.flip(run(owner, "approve", late, 600_000)))._tag, "Missing")
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("serializes claims and limits the guest to independently confirmed demo grants", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const run = command(db)
        const invitation = { label: "Tester", days: 7, redeemHours: 12 }
        const alpha = yield* run(owner, "invite", { ...invitation, app: "alpha", role: "tester" }).pipe(
          Effect.flatMap(invited)
        )

        const claim = Effect.result(run(guest, "claim", alpha))
        const race = yield* Effect.all([claim, claim], { concurrency: 2 })
        assert.sameMembers(race.map((r) => r._tag), ["Success", "Failure"])
        assert.strictEqual((yield* Effect.flip(run(guest, "demo", { app: "alpha" })))._tag, "Forbidden")
        yield* run(owner, "confirm", alpha)
        assert.strictEqual(
          (yield* Effect.flip(run(guest, "demo", { app: "alpha", resource: randomUUID() })))._tag,
          "Invalid"
        )
        assert.strictEqual(
          (yield* Effect.flip(
            db.transaction((tx) => authorize(call(tx, guest, 0), undefined, "alpha", "read", randomUUID()))
          ))._tag,
          "Forbidden"
        )
        yield* run(guest, "demo", { app: "alpha", message: "private note" })

        const beta = yield* run(owner, "invite", { ...invitation, app: "beta", role: "reader" }).pipe(
          Effect.flatMap(invited)
        )
        yield* run(guest, "claim", beta)
        yield* run(owner, "confirm", beta)
        const seed = [{ id: "example", message: "Sample note" }]
        assert.deepStrictEqual(yield* run(guest, "demo", { app: "beta" }), {
          environment: "demo",
          role: "reader",
          app: "beta",
          items: seed
        })
        assert.strictEqual(
          (yield* Effect.flip(run(guest, "demo", { app: "beta", message: "no write" })))._tag,
          "Forbidden"
        )

        yield* run(owner, "reset", alpha)
        assert.deepStrictEqual(yield* run(guest, "demo", { app: "alpha" }), {
          environment: "demo",
          role: "tester",
          app: "alpha",
          items: seed
        })
        yield* run(owner, "cancel", alpha)
        const changes = yield* db.select().from(outbox).where(eq(outbox.app, "alpha"))
        const lifecycle = changes.filter((event) => event.resourceId === alpha.id)
        assert.sameMembers(lifecycle.map((event) => event.name), [
          "identity.invitation.created",
          "identity.invitation.accepted",
          "identity.guest.granted",
          "identity.guest.revoked",
          "identity.invitation.revoked"
        ])
        const notes = changes.filter((event) => event.resource === "demo").sort((a, b) => a.revision - b.revision)
        assert.deepStrictEqual(notes.map((event) => event.name), ["demo.resource.created", "demo.resource.deleted"])
        assert.strictEqual(notes[0].resourceId, notes[1].resourceId)
        for (const event of changes) assert.deepStrictEqual(event.payload, { id: event.resourceId })

        assert.strictEqual((yield* Effect.flip(run(guest, "demo", { app: "alpha" })))._tag, "Forbidden")
        yield* run(guest, "demo", { app: "beta" })
        assert.strictEqual((yield* Effect.flip(run(guest, "demo", { app: "beta" }, 604_800_000)))._tag, "Forbidden")
        yield* run(owner, "disable", { guestId: guest.id })
        assert.strictEqual((yield* Effect.flip(run(guest, "demo", { app: "beta" })))._tag, "Forbidden")
      }).pipe(Effect.provide(runtime))
    }))
})

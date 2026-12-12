import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { guests } from "@envoyos/identity/access/Schema"
import type { Actor } from "@envoyos/identity/Contract"
import { sharing, suspendShares } from "@envoyos/sharing/index"
import { eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { alphaItems } from "../../src/modules/fixtures/Schema.ts"
import { Postgres } from "../setup/Postgres.ts"

const owner: Actor = { id: randomUUID(), kind: "owner", fresh: true }
const created = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String, fragment: Schema.String }))
const redeemed = Schema.decodeUnknownEffect(Schema.Struct({ session: Schema.String }))

const example = Effect.gen(function*() {
  const db = yield* Database
  const resourceId = randomUUID()
  yield* db.insert(alphaItems).values({ id: resourceId, message: "private" })

  const request = (actor: Actor | undefined, op: string, input: unknown, now = 0) =>
    db.transaction((tx) =>
      sharing(
        { tx, actor, now, origin: "https://share.envoyos.localhost", traceId: randomUUID(), apps: ["alpha"] },
        "share-" + op,
        input,
        (_app, id) =>
          tx.select().from(alphaItems).where(eq(alphaItems.id, id)).pipe(Effect.map((rows) => rows[0]?.message))
      )
    )

  const create = (options: object) =>
    request(owner, "create", { app: "alpha", resourceId, actions: ["preview"], expiresAt: 100_000, ...options }).pipe(
      Effect.flatMap(created)
    )
  const redeem = (fragment: string, actor?: Actor) =>
    request(actor, "redeem", { fragment }).pipe(Effect.flatMap(redeemed))

  return { db, resourceId, request, create, redeem }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Resource sharing", (it) => {
  it.effect("admits one simultaneous redemption and cuts off the winning session on revocation", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { request, create, redeem } = yield* example
        const { id, fragment } = yield* create({ audience: "link", limit: 1 })
        assert.strictEqual((yield* Effect.flip(redeem(id)))._tag, "Unauthorized")

        const claim = redeem(fragment).pipe(Effect.catchTag("Unauthorized", () => Effect.succeed({ session: "" })))
        const attempts = yield* Effect.all([claim, claim], { concurrency: 2 })
        const sessions = attempts.map((result) => result.session).filter(Boolean)
        assert.lengthOf(sessions, 1)

        const session = sessions[0]
        const read = request(undefined, "access", { session, action: "preview" })
        assert.deepStrictEqual(yield* read, { content: "private" })
        assert.strictEqual(
          (yield* Effect.flip(request(owner, "access", { session, action: "download" })))._tag,
          "Unauthorized"
        )
        yield* request(owner, "revoke", { id })
        assert.strictEqual((yield* Effect.flip(read))._tag, "Unauthorized")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("rechecks the named recipient and immutable version while publication can be revoked independently", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, resourceId, request, create, redeem } = yield* example
        const guest: Actor = { kind: "guest", fresh: true, id: randomUUID() }
        yield* db.insert(guests).values({ id: guest.id })
        const named = yield* create({ audience: "guest", guestId: guest.id })
        assert.strictEqual((yield* Effect.flip(redeem(named.fragment, owner)))._tag, "Unauthorized")
        const { session } = yield* redeem(named.fragment, guest)
        const read = { session, action: "preview" }
        assert.strictEqual((yield* Effect.flip(request(undefined, "access", read)))._tag, "Unauthorized")
        assert.strictEqual((yield* Effect.flip(create({ audience: "public" })))._tag, "Unauthorized")

        const published = yield* create({ audience: "public", confirm: true })
        const publicSession = yield* redeem(published.fragment)
        yield* request(owner, "revoke", { id: published.id })
        assert.strictEqual(
          (yield* Effect.flip(request(undefined, "access", { ...publicSession, action: "preview" })))._tag,
          "Unauthorized"
        )
        assert.deepStrictEqual(yield* request(guest, "access", read), { content: "private" })

        yield* db.update(alphaItems).set({ message: "new" }).where(eq(alphaItems.id, resourceId))
        assert.strictEqual((yield* Effect.flip(request(guest, "access", read)))._tag, "Unauthorized")
        yield* db.delete(alphaItems).where(eq(alphaItems.id, resourceId))
        assert.strictEqual((yield* Effect.flip(request(guest, "access", read)))._tag, "Unauthorized")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("throttles passphrase guesses and keeps upload-only sessions write-only until expiry or recovery", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, request, create } = yield* example
        const passphrase = randomUUID()
        const { fragment } = yield* create({ audience: "link", actions: ["upload"], passphrase })
        const wrong = request(undefined, "redeem", { fragment, passphrase: randomUUID() })
        yield* Effect.all([wrong, wrong, wrong, wrong, wrong])
        const open = (now: number) =>
          request(undefined, "redeem", { fragment, passphrase }, now).pipe(Effect.flatMap(redeemed))
        assert.strictEqual((yield* Effect.flip(open(59_999)))._tag, "Unauthorized")
        const { session } = yield* open(60_000)
        const send = (now: number) => request(undefined, "access", { session, action: "upload", content: "hello" }, now)
        yield* send(99_999)
        assert.strictEqual((yield* Effect.flip(send(100_000)))._tag, "Unauthorized")
        assert.strictEqual(
          (yield* Effect.flip(request(undefined, "access", { session, action: "preview" }, 99_999)))._tag,
          "Unauthorized"
        )
        yield* db.transaction((tx) =>
          suspendShares({
            tx,
            actor: owner,
            now: 99_999,
            origin: "https://auth.envoyos.localhost",
            apps: ["alpha"],
            traceId: randomUUID()
          })
        )
        assert.strictEqual((yield* Effect.flip(send(99_999)))._tag, "Unauthorized")
      }).pipe(Effect.provide(runtime))
    }))
})

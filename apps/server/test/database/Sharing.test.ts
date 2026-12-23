import { assert, layer } from "@effect/vitest"
import { sha256Base64Url, sha256Hex } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { guests } from "@envoyos/identity/access/Schema"
import type { Actor } from "@envoyos/identity/Contract"
import { events } from "@envoyos/identity/Schema"
import type { ShareAccess } from "@envoyos/protocol/Sharing"
import { GuestId, OwnerId, ShareId } from "@envoyos/sdk/Identifiers"
import { expireShares } from "@envoyos/sharing/Retention"
import { shares, shareSessions, shareUploads } from "@envoyos/sharing/Schema"
import { accessShare } from "@envoyos/sharing/shares/Access"
import { createShare, revokeShare } from "@envoyos/sharing/shares/Issue"
import { redeemShare } from "@envoyos/sharing/shares/Redeem"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import { suspendShares } from "@envoyos/sharing/shares/Suspension"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, ConfigProvider, Effect, Fiber, Layer, Schema } from "effect"
import { FetchHttpClient, HttpRouter } from "effect/http"
import type { SqlError } from "effect/sql/SqlError"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import sharp from "sharp"

import { documentResolver } from "../../../../packages/runtime/src/Sharing.ts"
import { alphaItems } from "../../src/modules/fixtures/Schema.ts"
import { documentOperation, resolveDocument } from "../../src/modules/identity/Documents.ts"
import { domain } from "../fixtures/Applications.ts"
import { recordingFetch } from "../fixtures/Fetch.ts"
import { installedContext, noVault, proofKeyFor } from "../fixtures/Installation.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"
import { identityEndpoints } from "./IdentityEndpoints.ts"

const owner: Actor = { id: OwnerId.make(randomUUID()), kind: "owner", fresh: true }
const created = Schema.decodeUnknownEffect(Schema.Struct({ id: ShareId, fragment: Schema.String }))
const redeemed = Schema.decodeUnknownEffect(Schema.Struct({ session: Schema.String }))

const example = Effect.gen(function*() {
  const db = yield* Database
  const resourceId = randomUUID()
  yield* db.insert(alphaItems).values({ id: resourceId, message: "private" })

  const call = (tx: Transaction, actor: Actor | undefined, now: number) => ({
    tx,
    actor,
    now,
    origin: "https://share.os.localhost",
    traceId: randomUUID(),
    apps: ["alpha"]
  })
  const resolve = (tx: Transaction) => (_app: string, id: string) =>
    tx.select().from(alphaItems).where(eq(alphaItems.id, id)).pipe(Effect.map((rows) => rows[0]?.message))

  // Creation and redemption hash passphrases between short transactions, as the request paths do.
  const transact = (actor: Actor | undefined, now: number): Transact<EffectDrizzleQueryError | SqlError> => (work) =>
    db.transaction((tx) => work(resolve(tx)).pipe(asRequest(call(tx, actor, now))))

  // Each step runs in its own transaction, as on the request paths.
  const request = Effect.fnUntraced(
    function*(actor: Actor | undefined, op: "create" | "redeem" | "revoke" | "access", input: unknown, now = 0) {
      const steps = transact(actor, now)

      if (op === "create") return yield* createShare(steps, input)
      if (op === "redeem") return yield* redeemShare(steps, input)
      if (op === "revoke") {
        return yield* db.transaction((tx) => revokeShare(input).pipe(asRequest(call(tx, actor, now))))
      }

      const { session, ...rest } = input as typeof ShareAccess.Type & { readonly session: string }
      return yield* accessShare(steps, session, rest)
    }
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
        assert.strictEqual((yield* Effect.flip(redeem(id)))._tag, "Missing")

        const claim = redeem(fragment).pipe(Effect.catchTag("Missing", () => Effect.succeed({ session: "" })))
        const attempts = yield* Effect.all([claim, claim], { concurrency: 2 })
        const sessions = attempts.map((result) => result.session).filter(Boolean)
        assert.lengthOf(sessions, 1)

        const session = sessions[0]
        const read = request(undefined, "access", { session, action: "preview" })
        assert.deepStrictEqual(yield* read, { content: "private" })
        assert.strictEqual(
          (yield* Effect.flip(request(owner, "access", { session, action: "download" })))._tag,
          "Forbidden"
        )
        yield* request(owner, "revoke", { id })
        assert.strictEqual((yield* Effect.flip(read))._tag, "Unauthorized")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("refuses a redemption whose share is revoked between its read and its write", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, create } = yield* example
        const { id, fragment } = yield* create({ audience: "link" })
        let opened = 0
        const transact: Transact<SqlError | EffectDrizzleQueryError> = (work) =>
          Effect.suspend(() =>
            ++opened === 2
              ? Effect.asVoid(db.update(shares).set({ revokedAt: 1 }).where(eq(shares.id, id)))
              : Effect.void
          ).pipe(Effect.andThen(db.transaction((tx) =>
            work(() => Effect.succeed("private")).pipe(asRequest({
              tx,
              actor: undefined,
              now: 0,
              origin: "https://share.os.localhost",
              traceId: randomUUID(),
              apps: ["alpha"]
            }))
          )))

        yield* redeemShare(transact, { fragment }).pipe(expectFailure({ _tag: "Missing" }))

        assert.strictEqual(opened, 2)
        assert.isEmpty(yield* db.select().from(shareSessions).where(eq(shareSessions.shareId, id)))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("rechecks the named recipient and immutable version while publication can be revoked independently", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, resourceId, request, create, redeem } = yield* example
        const guest: Actor = { kind: "guest", fresh: true, id: GuestId.make(randomUUID()) }
        yield* db.insert(guests).values({ id: guest.id })
        const named = yield* create({ audience: "guest", guestId: guest.id })
        assert.strictEqual((yield* Effect.flip(redeem(named.fragment, owner)))._tag, "Missing")
        const { session } = yield* redeem(named.fragment, guest)
        const read = { session, action: "preview" }
        assert.strictEqual((yield* Effect.flip(request(undefined, "access", read)))._tag, "Unauthorized")
        assert.strictEqual((yield* Effect.flip(create({ audience: "public" })))._tag, "Invalid")

        const published = yield* create({ audience: "public", confirm: true })
        const publicSession = yield* redeem(published.fragment)
        yield* request(owner, "revoke", { id: published.id })
        assert.strictEqual(
          (yield* Effect.flip(request(undefined, "access", { ...publicSession, action: "preview" })))._tag,
          "Unauthorized"
        )
        assert.deepStrictEqual(yield* request(guest, "access", read), { content: "private" })

        yield* db.update(alphaItems).set({ message: "new" }).where(eq(alphaItems.id, resourceId))
        assert.strictEqual((yield* Effect.flip(request(guest, "access", read)))._tag, "Forbidden")
        yield* db.delete(alphaItems).where(eq(alphaItems.id, resourceId))
        assert.strictEqual((yield* Effect.flip(request(guest, "access", read)))._tag, "Forbidden")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("slides a session while it is used, up to 12 hours and never past the link's expiry", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { request, create } = yield* example
        const minute = 60_000
        const hour = 60 * minute
        const open = (fragment: string) => request(undefined, "redeem", { fragment }, 0).pipe(Effect.flatMap(redeemed))
        const check = (session: string, now: number) => request(undefined, "access", { session, check: true }, now)

        const week = yield* create({ audience: "link", expiresAt: 13 * hour })
        const { session } = yield* open(week.fragment)

        assert.deepStrictEqual(yield* check(session, 10 * minute), { valid: true, expiresAt: 25 * minute })
        assert.deepStrictEqual(yield* check(session, 24 * minute), { valid: true, expiresAt: 39 * minute })
        yield* check(session, 39 * minute).pipe(expectFailure({ _tag: "Unauthorized" }))

        const reader = yield* open(week.fragment)
        for (let now = 14 * minute; now < 12 * hour; now += 14 * minute) yield* check(reader.session, now)
        yield* check(reader.session, 12 * hour).pipe(expectFailure({ _tag: "Unauthorized" }))

        const short = yield* create({ audience: "link", expiresAt: 20 * minute })
        const brief = yield* open(short.fragment)

        assert.deepStrictEqual(yield* check(brief.session, 10 * minute), { valid: true, expiresAt: 20 * minute })
        yield* check(brief.session, 20 * minute).pipe(expectFailure({ _tag: "Unauthorized" }))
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
        assert.strictEqual((yield* Effect.flip(open(59_999)))._tag, "RateLimited")
        const { session } = yield* open(60_000)
        const send = (now: number) => request(undefined, "access", { session, action: "upload", content: "hello" }, now)
        yield* Effect.repeat(send(99_999), { times: 9 })
        yield* send(99_999).pipe(expectFailure({ _tag: "QuotaExceeded" }))
        assert.strictEqual((yield* Effect.flip(send(100_000)))._tag, "Unauthorized")
        assert.strictEqual(
          (yield* Effect.flip(request(undefined, "access", { session, action: "preview" }, 99_999)))._tag,
          "Forbidden"
        )
        yield* db.transaction((tx) =>
          suspendShares().pipe(asRequest({
            tx,
            actor: owner,
            now: 99_999,
            origin: "https://os.localhost",
            apps: ["alpha"],
            traceId: randomUUID()
          }))
        )
        assert.strictEqual((yield* Effect.flip(send(99_999)))._tag, "Unauthorized")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("refuses a wrong passphrase over HTTP without a lost session and counts the failure", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const post = yield* identityEndpoints({ FIXTURES: "true" })

      yield* Effect.gen(function*() {
        const { db, create } = yield* example
        // The server reads the live clock, so the share must outlast it.
        const { id, fragment } = yield* create({ audience: "link", passphrase: randomUUID(), expiresAt: 8.64e15 })

        const response = yield* post(
          "share-redeem",
          { fragment, passphrase: randomUUID() },
          undefined,
          "share." + domain
        )
        const [row] = yield* db.select({ failures: shares.failures }).from(shares).where(eq(shares.id, id))

        assert.strictEqual(response.status, 403)
        assert.strictEqual(row.failures, 1)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("does not count a correct passphrase as a failure when the shared item is gone", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, resourceId, request, create } = yield* example
        const passphrase = randomUUID()
        const { id, fragment } = yield* create({ audience: "link", passphrase })
        yield* db.delete(alphaItems).where(eq(alphaItems.id, resourceId))

        yield* request(undefined, "redeem", { fragment, passphrase }).pipe(expectFailure({ _tag: "Missing" }))
        const [row] = yield* db.select({ failures: shares.failures }).from(shares).where(eq(shares.id, id))

        assert.strictEqual(row.failures, 0)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("doubles the passphrase wait after each failure past five and audits text reads", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const { db, request, create } = yield* example
        const passphrase = randomUUID()
        const { id, fragment } = yield* create({ audience: "link", passphrase, expiresAt: 10_000_000 })
        const attempt = (now: number, guess = randomUUID()) =>
          request(undefined, "redeem", { fragment, passphrase: guess }, now)
        const locked = (now: number) => attempt(now, passphrase).pipe(expectFailure({ _tag: "RateLimited" }))

        for (let failure = 0; failure < 5; failure++) {
          assert.deepStrictEqual(yield* attempt(0), { denied: true })
        }

        yield* locked(59_999)
        assert.deepStrictEqual(yield* attempt(61_000), { denied: true })
        yield* locked(180_999)
        assert.deepStrictEqual(yield* attempt(181_000), { denied: true })
        yield* locked(420_999)

        const { session } = yield* attempt(421_000, passphrase).pipe(Effect.flatMap(redeemed))
        const [reset] = yield* db.select().from(shares).where(eq(shares.id, id))

        assert.strictEqual(reset.failures, 0)
        assert.deepStrictEqual(yield* request(undefined, "access", { session, action: "preview" }, 421_000), {
          content: "private"
        })
        assert.lengthOf(
          yield* db.select().from(events).where(and(eq(events.target, id), eq(events.action, "share.preview"))),
          1
        )
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("binds the reviewed document, follows edits only by consent and checks the source again for every reader", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { db, installation, request } = yield* installedContext
        const credential = randomUUID()
        const app = {
          ...installation,
          credential: sha256Base64Url(credential),
          proofKey: yield* proofKeyFor(installation.id, credential),
          grants: ["sharing.documents"]
        }
        const now = yield* Clock.currentTimeMillis
        const id = randomUUID()
        const view = (content: string, images?: ReadonlyArray<string>) => ({
          title: "Journal",
          content,
          ...(images ? { images } : {}),
          revision: sha256Hex(JSON.stringify(images ? ["Journal", content, images] : ["Journal", content]))
        })
        const first = view("A single page")
        let current: typeof first | undefined = first
        const config = ConfigProvider.fromUnknown({
          ENVOYOS_ORIGIN: app.origin,
          ENVOYOS_CREDENTIAL: credential,
          ENVOYOS_INSTALLATION: app.id
        })
        const route = documentResolver((kind, record) =>
          Effect.succeed(kind === "entry" && record === id ? current : undefined)
        )
        const api = HttpRouter.toWebHandler(
          route.pipe(Layer.provide(ConfigProvider.layer(config))),
          { disableLogger: true }
        )
        yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))
        let tamper = false
        let gate: { readonly reached: () => void; readonly held: Promise<void> } | undefined
        const { fetch: send, requests } = recordingFetch((outgoing) => {
          outgoing.headers.set("host", new URL(app.origin).host)
          if (tamper) outgoing.headers.set("x-envoyos-proof", "x".repeat(43))
          if (!gate) return api.handler(outgoing)

          const { reached, held } = gate
          gate = undefined
          reached()
          return held.then(() => api.handler(outgoing))
        })
        // Resolving a document ends in `Missing` on any failure, so the outbound rules are checked on the records.
        const sentSafely = () => {
          assert.isNotEmpty(requests)
          for (const outgoing of requests.splice(0)) {
            assert.strictEqual(outgoing.url, app.origin + "/envoyos/document")
            assert.strictEqual(outgoing.redirect, "error")
            assert.isFalse(outgoing.headers.has("cookie"))
            assert.isFalse(outgoing.headers.has("authorization"))
          }
        }
        // Publishing returns the step that runs after the installed request commits.
        const manage = (payload: Schema.Json) =>
          db.transaction((tx) =>
            documentOperation(app, "entry", payload, "https://share.os.localhost").pipe(
              asRequest({ ...request, now, tx })
            )
          ).pipe(
            Effect.flatMap((result) =>
              Effect.gen(function*() {
                return Effect.isEffect(result) ? yield* result : result
              })
            ),
            Effect.provideService(FetchHttpClient.Fetch, send)
          )
        const publish = (options: Schema.Json, revision = first.revision) =>
          manage({
            action: "publish",
            id,
            revision,
            options
          }).pipe(
            Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ token: Schema.String, id: ShareId })))
          )
        const transact =
          (installed: ReadonlyArray<typeof app>): Transact<SqlError | EffectDrizzleQueryError> => (work) =>
            db.transaction((tx) =>
              work((_app, _id, _actions, _type, _live, descriptor) =>
                descriptor
                  ? resolveDocument(app, descriptor).pipe(
                    Effect.provide([FetchHttpClient.layer, noVault]),
                    Effect.orDie
                  )
                  : Effect.succeed(undefined)
              ).pipe(asRequest({ ...request, now, tx, installed, actor: undefined }))
            )
        // Requests are decoded at run time, and some cases here send ones the schema refuses.
        const visit = (input: { readonly session: string; readonly [field: string]: unknown }, installed = [app]) =>
          accessShare(transact(installed), input.session, input as unknown as typeof ShareAccess.Type).pipe(
            Effect.provideService(FetchHttpClient.Fetch, send)
          )
        const open = (fragment: string) =>
          redeemShare(transact([app]), { fragment }).pipe(
            Effect.provideService(FetchHttpClient.Fetch, send),
            Effect.flatMap(redeemed)
          )
        const expiresAt = now + 60000
        tamper = true
        yield* publish({ expiresAt }).pipe(expectFailure({ _tag: "Missing" }))
        tamper = false
        sentSafely()
        yield* publish({ expiresAt }, view("Wrong").revision).pipe(expectFailure({ _tag: "Conflict" }))
        yield* publish({ expiresAt, actions: ["comment"] }).pipe(expectFailure({ _tag: "Invalid" }))
        const pinned = yield* publish({ expiresAt })
        const live = yield* publish({ expiresAt, live: true, actions: ["preview", "comment"] })
        const fixed = yield* open(pinned.token)
        const viewer = yield* open(live.token)
        const read = { ...fixed, action: "preview" }
        assert.deepStrictEqual(yield* visit(read), first)

        // One viewer's document read waits in the app. Another viewer of the same share must not wait behind it.
        const other = yield* open(pinned.token)
        let release = () => {}
        let reached = () => {}
        const arrived = new Promise<void>((resolve) => {
          reached = resolve
        })
        gate = {
          reached,
          held: new Promise((resolve) => {
            release = resolve
          })
        }
        const waiting = yield* visit(read).pipe(Effect.forkChild)
        yield* Effect.promise(() => arrived)
        const idle = yield* db.select({ count: sql<number>`count(*)::int` }).from(sql`pg_stat_activity`).where(
          sql`datname = current_database() and state like 'idle in transaction%'`
        )
        assert.deepStrictEqual(idle, [{ count: 0 }])
        assert.deepStrictEqual(yield* visit({ ...other, action: "preview" }).pipe(Effect.timeout("5 seconds")), first)
        release()
        assert.deepStrictEqual(yield* Fiber.join(waiting), first)
        yield* visit({ ...fixed, action: "download" }).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* visit(read, []).pipe(expectFailure({ _tag: "Unauthorized" }))
        yield* visit(read, [{ ...app, revision: app.revision + 1 }]).pipe(
          expectFailure({ _tag: "Unauthorized" })
        )
        const comment = { ...viewer, action: "comment", content: "Review", revision: first.revision }
        yield* visit(comment)
        assert.containsSubset(yield* manage({ action: "list", id }), [{ id: live.id, comments: ["Review"] }])
        yield* Effect.repeat(visit(comment), { times: 48 })
        yield* visit(comment).pipe(expectFailure({ _tag: "QuotaExceeded" }))
        assert.deepStrictEqual(yield* manage({ action: "list", id: randomUUID() }), [])

        const image = sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).jpeg()
        const tagged = yield* Effect.promise(() => image.clone().withMetadata().toBuffer())
        for (const invalid of ["/9j/AA==", "/9j/AP/Z", tagged.toString("base64")]) {
          current = view(first.content, [invalid])
          yield* publish({ expiresAt }, current.revision).pipe(expectFailure({ _tag: "Missing" }))
        }

        // A preview changes the reviewed revision even when the text stays the same.
        const jpeg = yield* Effect.promise(() => image.toBuffer())
        const illustrated = view(first.content, [jpeg.toString("base64")])
        current = { ...illustrated, revision: first.revision }
        yield* publish({ expiresAt }).pipe(expectFailure({ _tag: "Missing" }))

        current = illustrated
        yield* visit(comment).pipe(expectFailure({ _tag: "Conflict" }))
        assert.deepStrictEqual(yield* visit({ ...viewer, action: "preview" }), illustrated)
        const copy = yield* open((yield* publish({ expiresAt }, illustrated.revision)).token)

        current = view("Updated")
        assert.deepStrictEqual(yield* visit({ ...copy, action: "preview" }), illustrated)
        yield* visit({ ...copy, action: "download" }).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* visit(comment).pipe(expectFailure({ _tag: "Conflict" }))
        assert.deepStrictEqual(yield* visit(read), first)
        assert.deepStrictEqual(yield* visit({ ...viewer, action: "preview" }), current)
        assert.deepStrictEqual(yield* visit({ ...viewer, check: true }), {
          valid: true,
          expiresAt,
          revision: current.revision
        })
        yield* manage({ action: "revoke", id: randomUUID(), shareId: live.id }).pipe(
          expectFailure({ _tag: "Missing" })
        )
        yield* manage({ action: "revoke", id, shareId: live.id })
        yield* visit({ ...viewer, check: true }).pipe(expectFailure({ _tag: "Unauthorized" }))
        const incompatible = yield* publish({ expiresAt }, current.revision)
        const oldReader = yield* open(incompatible.token)
        yield* db.update(shares).set({ version: "unsupported" }).where(eq(shares.id, incompatible.id))
        yield* visit({ ...oldReader, check: true }).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* open(incompatible.token).pipe(expectFailure({ _tag: "Missing" }))
        yield* manage({ action: "revoke", id, shareId: incompatible.id })
        current = undefined
        yield* visit(read).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* open(pinned.token).pipe(expectFailure({ _tag: "Missing" }))
        yield* db.update(shares).set({ expiresAt: now }).where(eq(shares.id, pinned.id))
        yield* expireShares(now, 500)
        const [expired] = yield* db.select().from(shares).where(eq(shares.id, pinned.id))
        assert.isNull(expired.snapshot)
        assert.isEmpty(yield* db.select().from(shareUploads).where(eq(shareUploads.shareId, live.id)))
        sentSafely()
      }).pipe(Effect.provide(Layer.merge(runtime, noVault)), Effect.scoped, TestClock.withLive)
    }))
})

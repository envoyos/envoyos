/**
 * File handoffs between installed apps: a token the owner's link allows, bound to one recipient, used once and only
 * for ten minutes, and adopted as a copy the recipient owns and pays for.
 */
import { assert, describe, layer } from "@effect/vitest"
import { revoke } from "@envoyos/applications/Links"
import type { Installation } from "@envoyos/applications/Registry"
import { appLinks, installations } from "@envoyos/applications/Schema"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import type { Actor } from "@envoyos/identity/Contract"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { make } from "@envoyos/sdk/Jobs"
import { HandoffToken, StoredFile } from "@envoyos/sdk/Storage"
import { verifyFiles } from "@envoyos/storage/maintenance/Verification"
import { quotas } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { submit } from "@envoyos/workflows/Installed"
import { and, eq } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { storageOperation } from "../../src/modules/storage/Installed.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { identified, inStorage } from "../fixtures/InstalledStorage.ts"
import { installedWorker } from "../fixtures/InstalledWorker.ts"
import { asRequest, transactAs } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

// One installed storage call at the test clock's current time, so a case can let a token expire. `between` runs after
// the authorization commits and before the provider work.
const call = Effect.fnUntraced(
  function*(
    installation: Installation,
    actor: Actor,
    operation: string,
    payload: Schema.Json,
    between: Effect.Effect<unknown, EffectDrizzleQueryError> = Effect.void
  ) {
    const db = yield* Database
    const now = yield* Clock.currentTimeMillis
    const request = { actor, now, apps: [], origin: "local", traceId: randomUUID() }

    const value = yield* db.transaction((tx) =>
      storageOperation(installation, "storage.objects." + operation, "entry", payload).pipe(
        asRequest({ ...request, tx })
      )
    )
    yield* between

    return Effect.isEffect(value) ? yield* value : value
  }
)

// Drive holds a published `abc`. The owner granted Notes and Mail each a `files` link to Drive.
const linked = Effect.gen(function*() {
  const db = yield* Database
  const drive = yield* seedInstallation({ slug: "drive" })
  const { owner, actor } = drive
  const notes = (yield* seedInstallation({ slug: "notes", owner })).installation
  const mail = (yield* seedInstallation({ slug: "mail", owner })).installation

  const body = Buffer.from("abc")
  const { id } = yield* drive.invoke("objects.reserve", {
    key: randomUUID(),
    name: "note.txt",
    mediaType: "text/plain",
    bytes: body.length,
    sha256: sha256Hex(body)
  }).pipe(Effect.flatMap(identified))
  yield* drive.invoke("objects.write", { id, body: body.toString("base64") })
  const file = (yield* drive.invoke("objects.publish", { id, consent: false }).pipe(Effect.flatMap(identified))).id

  const grant = (caller: Installation) =>
    db.insert(appLinks).values({
      caller: caller.id,
      provider: drive.installation.slug,
      publisher: "test",
      kind: "files",
      name: "*",
      version: 0,
      state: "granted",
      grantedAt: drive.now
    }).returning()
  const [link] = yield* grant(notes)
  yield* grant(mail)

  const handoff = (to: Installation = notes) =>
    call(drive.installation, actor, "handoff", { id: file, to: to.slug }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(HandoffToken))
    )
  const adopt = (token: string, by: Installation = notes) =>
    call(by, actor, "adopt", { token }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(StoredFile)))

  return { db, drive: drive.installation, token: drive.token, notes, mail, owner, actor, file, link, handoff, adopt }
})

layer(Postgres.storage, { timeout: "90 seconds" })("Storage handoff", (it) => {
  describe("adoption", () => {
    it.effect("copies the file to a blob of the recipient that verifies and outlives the sender's file", () =>
      inStorage(Effect.gen(function*() {
        const { drive, notes, actor, file, handoff, adopt } = yield* linked

        const { token } = yield* handoff()
        const copy = yield* adopt(token)
        yield* call(drive, actor, "delete", { id: file })

        assert.containsSubset(copy, { name: "note.txt", bytes: 3, version: 1 })
        assert.notStrictEqual(copy.id, file)
        assert.deepStrictEqual(yield* verifyFiles(notes.id), { verified: 1, bytes: 3 })
        assert.containsSubset(yield* call(notes, actor, "read", { id: copy.id }), { body: "YWJj" })
      })))

    it.effect("hides the recipient's copy from the sender", () =>
      inStorage(Effect.gen(function*() {
        const { drive, actor, handoff, adopt } = yield* linked

        const copy = yield* adopt((yield* handoff()).token)

        yield* call(drive, actor, "read", { id: copy.id }).pipe(expectFailure({ _tag: "Missing" }))
      })))

    it.effect("charges the recipient's quota and keeps a refused token usable", () =>
      inStorage(Effect.gen(function*() {
        const { db, notes, owner, handoff, adopt } = yield* linked
        yield* db.insert(quotas).values({ app: notes.id, owner: owner.id, limitBytes: 2 })

        const { token } = yield* handoff()
        yield* adopt(token).pipe(expectFailure({ _tag: "UploadError", reason: "QuotaExceeded" }))
        yield* db.update(quotas).set({ limitBytes: 3 }).where(
          and(eq(quotas.app, notes.id), eq(quotas.owner, owner.id))
        )

        assert.containsSubset(yield* adopt(token), { bytes: 3 })
      })))

    it.effect("keeps the token usable when the copy fails after the checks", () =>
      inStorage(Effect.gen(function*() {
        const { db, notes, owner, actor, handoff, adopt } = yield* linked
        const { token } = yield* handoff()
        const quota = and(eq(quotas.app, notes.id), eq(quotas.owner, owner.id))

        yield* call(notes, actor, "adopt", { token }, db.update(quotas).set({ limitBytes: 2 }).where(quota)).pipe(
          expectFailure({ _tag: "UploadError", reason: "QuotaExceeded" })
        )
        yield* db.update(quotas).set({ limitBytes: 3 }).where(quota)

        assert.containsSubset(yield* adopt(token), { bytes: 3 })
      })))
  })

  describe("tokens", () => {
    it.effect("refuse an app the token was not issued to", () =>
      inStorage(Effect.gen(function*() {
        const { mail, handoff, adopt } = yield* linked

        const { token } = yield* handoff()

        yield* adopt(token, mail).pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("refuse a second adoption", () =>
      inStorage(Effect.gen(function*() {
        const { handoff, adopt } = yield* linked
        const { token } = yield* handoff()

        yield* adopt(token)

        yield* adopt(token).pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("expire after ten minutes", () =>
      inStorage(Effect.gen(function*() {
        const { handoff, adopt } = yield* linked
        const { token, expiresAt } = yield* handoff()

        assert.strictEqual(expiresAt, (yield* Clock.currentTimeMillis) + 600_000)
        yield* TestClock.adjust("10 minutes")

        yield* adopt(token).pipe(expectFailure({ _tag: "Forbidden" }))
      })))
  })

  describe("workers", () => {
    it.effect("hand a file over from a job that declares the share capability", () =>
      inStorage(Effect.gen(function*() {
        const { db, drive, token, notes, owner, file, adopt } = yield* linked
        const job = make({
          name: "file.send",
          version: 1,
          timeout: 60000,
          attempts: 1,
          concurrency: 1,
          capabilities: ["storage.objects.share"],
          input: Schema.Struct({ id: Schema.String }),
          output: Schema.Struct({ token: Schema.String })
        })
        yield* db.update(installations).set({
          grants: [...drive.grants, "jobs.run"],
          release: { ...drive.release, manifest: { ...drive.release.manifest, jobs: [job] } }
        }).where(eq(installations.id, drive.id))

        const run = yield* submit(drive.id, owner.id, { job: job.name, version: 1, key: "send", input: { id: file } })
        const worker = yield* installedWorker(drive, token)
        assert.containsSubset(yield* worker.claim, { id: run.id })
        const response = yield* worker.post({
          _tag: "Service",
          capability: "storage.objects.handoff",
          resource: "entry",
          payload: { id: file, to: notes.slug },
          id: run.id,
          generation: 1
        })
        assert.strictEqual(response.status, 200)
        const { value } = yield* Effect.promise(() => response.json()).pipe(
          Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ value: HandoffToken })))
        )

        assert.containsSubset(yield* adopt(value.token), { name: "note.txt", bytes: 3 })
      })))
  })

  describe("authority", () => {
    it.effect("needs a link the owner granted, for the handoff and again for the adoption", () =>
      inStorage(Effect.gen(function*() {
        const { notes, owner, actor, link, handoff, adopt } = yield* linked
        const stranger = (yield* seedInstallation({ slug: "stranger", owner })).installation
        yield* handoff(stranger).pipe(expectFailure({ _tag: "Forbidden" }))

        const { token } = yield* handoff()
        yield* transactAs(actor)(revoke(notes.id, link.id, link.revision))

        yield* adopt(token).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* handoff().pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    describe("refuse a link that does not let files through", () => {
      const cases: ReadonlyArray<readonly [string, Partial<typeof appLinks.$inferInsert>]> = [
        ["a search link", { kind: "search", name: "entry" }],
        ["a paused event subscription", { kind: "events", name: "entry.changed", version: 1, mode: "paused" }],
        ["a link pinned to another publisher", { publisher: "other" }],
        ["a pending link", { state: "pending" }]
      ]

      for (const [name, change] of cases) {
        it.effect(name, () =>
          inStorage(Effect.gen(function*() {
            const { db, link, handoff, adopt } = yield* linked
            const { token } = yield* handoff()

            yield* db.update(appLinks).set(change).where(eq(appLinks.id, link.id))

            yield* handoff().pipe(expectFailure({ _tag: "Forbidden" }))
            yield* adopt(token).pipe(expectFailure({ _tag: "Forbidden" }))
          })))
      }

      it.effect("a link the other way", () =>
        inStorage(Effect.gen(function*() {
          const { db, drive, notes, link, handoff } = yield* linked
          yield* db.update(appLinks).set({ caller: drive.id, provider: notes.slug }).where(eq(appLinks.id, link.id))

          yield* handoff().pipe(expectFailure({ _tag: "Forbidden" }))
        })))
    })

    it.effect("needs the sender's share grant, in a request and in a job", () =>
      inStorage(Effect.gen(function*() {
        const { db, drive, token, notes, owner, actor, file } = yield* linked
        const job = make({
          name: "file.send",
          version: 1,
          timeout: 60000,
          attempts: 1,
          concurrency: 1,
          capabilities: ["storage.objects.read"],
          input: Schema.Struct({ id: Schema.String }),
          output: Schema.Struct({ token: Schema.String })
        })
        const grants = ["jobs.run", ...drive.grants.filter((grant) => grant !== "storage.objects.share")]
        yield* db.update(installations).set({
          grants,
          release: { ...drive.release, manifest: { ...drive.release.manifest, jobs: [job] } }
        }).where(eq(installations.id, drive.id))
        yield* call({ ...drive, grants }, actor, "handoff", { id: file, to: notes.slug }).pipe(
          expectFailure({ _tag: "Forbidden" })
        )

        const run = yield* submit(drive.id, owner.id, { job: job.name, version: 1, key: "send", input: { id: file } })
        const worker = yield* installedWorker(drive, token)
        assert.containsSubset(yield* worker.claim, { id: run.id })
        const response = yield* worker.post({
          _tag: "Service",
          capability: "storage.objects.handoff",
          resource: "entry",
          payload: { id: file, to: notes.slug },
          id: run.id,
          generation: 1
        })

        assert.strictEqual(response.status, 403)
      })))

    it.effect("refuse a guest on either side", () =>
      inStorage(Effect.gen(function*() {
        const { drive, notes, file, handoff } = yield* linked
        const guest = { kind: "guest", id: GuestId.make(randomUUID()), fresh: true } as const

        yield* call(drive, guest, "handoff", { id: file, to: notes.slug }).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* call(notes, guest, "adopt", { token: (yield* handoff()).token }).pipe(
          expectFailure({ _tag: "Forbidden" })
        )
      })))
  })
})

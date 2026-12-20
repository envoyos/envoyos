import { assert } from "@effect/vitest"
import type { Installation } from "@envoyos/applications/Registry"
import { installations } from "@envoyos/applications/Schema"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import type { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { InstalledSession } from "@envoyos/runtime/Installed"
import * as Storage from "@envoyos/runtime/Storage"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { sharing } from "@envoyos/sharing/Shares"
import type { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, ConfigProvider, Effect, Schema, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import sharp from "sharp"

import { resourceVersion } from "../../src/modules/storage/Access.ts"
import {
  installedStorageOperation,
  storageAvailability,
  storageOperation
} from "../../src/modules/storage/Installed.ts"
import { storageInventory } from "../../src/modules/storage/Inventory.ts"

/** @internal */
export const installedContext = Effect.gen(function*() {
  const db = yield* Database
  const actor = { kind: "owner", id: OwnerId.make(randomUUID()), fresh: true } as const
  // A file whose other cases enrolled the owner keeps that row. Nothing here joins on it.
  yield* db.insert(owner).values({ id: actor.id }).onConflictDoNothing()
  const installation: Installation = {
    id: InstallationId.make(randomUUID()),
    slug: "storage-fixture",
    name: null,
    lockedName: null,
    publisher: "test",
    credential: randomUUID(),
    digest: "test",
    revision: 1,
    restoring: null,
    restoreReceipt: null,
    restoreGeneration: 1,
    healthy: true,
    lastUsed: null,
    status: "active",
    origin: "https://storage-fixture.os.localhost",
    grants: [
      "storage.objects.share",
      "storage.objects.read",
      "storage.objects.reserve",
      "storage.objects.write",
      "storage.objects.publish",
      "storage.processing.run"
    ],
    release: {
      manifest: {
        format: 1,
        id: "storage-fixture",
        name: "Receipts",
        version: "1.0.0",
        description: "Test",
        resources: [{ name: "entry", label: "Entry" }, { name: "draft", label: "Draft" }],
        capabilities: { required: ["storage.objects.share"], optional: [] }
      },
      manifestDigest: "test",
      image: "test",
      apiMajor: 1,
      schema: { min: 1, max: 1 },
      features: ["http"],
      version: "1.0.0"
    }
  }
  yield* db.insert(installations).values(installation)
  const now = yield* Clock.currentTimeMillis
  const request = { actor, now, apps: [], origin: "local", traceId: randomUUID() }
  const prepare = (operation: string, payload: Schema.Json, resource = "entry", app = installation) =>
    db.transaction((tx) => storageOperation({ ...request, tx }, app, "storage." + operation, resource, payload))
  const invoke = Effect.fnUntraced(
    function*(operation: string, payload: Schema.Json, resource = "entry", app = installation) {
      const value = yield* prepare(operation, payload, resource, app)
      return Effect.isEffect(value) ? yield* value : value
    }
  )
  return { db, actor, installation, now, request, prepare, invoke }
})

export const installedStorage = Effect.gen(function*() {
  const { db, actor, installation, now, request, prepare, invoke } = yield* installedContext
  const body = Buffer.from("abc")
  const input = { bytes: body.length, sha256: sha256Hex(body), name: "note.txt", mediaType: "text/plain" }
  const reserve = (previousId?: string) =>
    invoke("objects.reserve", { ...input, key: randomUUID(), ...(previousId ? { previousId } : {}) }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String })))
    )
  const put = Effect.fnUntraced(function*(previousId?: string) {
    const { id } = yield* reserve(previousId)
    const write = { id, body: body.toString("base64") }
    yield* invoke("objects.write", write, "draft").pipe(expectFailure({ _tag: "Missing" }))
    yield* invoke("objects.write", { id, body: "AAAA" }).pipe(expectFailure({ _tag: "Invalid" }))
    yield* invoke("objects.write", write)
    const publish = invoke("objects.publish", { id, consent: false })
    const result = yield* publish
    assert.deepStrictEqual(yield* publish, result)
    return yield* Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String, version: Schema.Int }))(result)
  })
  yield* invoke("objects.configure", { mediaTypes: ["text/plain"], retentionMs: 86400000, limitBytes: 6 })
  yield* invoke("objects.reserve", { ...input, key: randomUUID(), mediaType: "image/png" }).pipe(
    expectFailure({ _tag: "UploadError", reason: "Invalid" })
  )
  const cancelled = yield* reserve()
  yield* invoke("objects.write", { id: cancelled.id, abort: true })
  yield* invoke("objects.write", { id: cancelled.id, abort: true })
  assert.containsSubset(yield* invoke("objects.read", { capacity: true }), { reserved: 0 })
  const first = yield* put()
  assert.strictEqual(first.version, 1)
  const job = { id: first.id, kind: "metadata", consent: false }
  const lease = yield* prepare("processing.run", job)
  if (!Effect.isEffect(lease)) return yield* Effect.die("Expected work after commit")

  assert.containsSubset(yield* invoke("processing.run", job), { state: "retry", attempts: 1 })
  yield* db.update(installations).set({ revision: 2 }).where(eq(installations.id, installation.id))
  yield* lease.pipe(expectFailure({ _tag: "Conflict" }))
  yield* db.update(installations).set({ revision: 1 }).where(eq(installations.id, installation.id))
  yield* TestClock.adjust("1 second")
  assert.containsSubset(yield* invoke("processing.run", job), { state: "completed", attempts: 2 })

  const read = { id: first.id }
  assert.deepStrictEqual(yield* invoke("objects.read", read), { body: "YWJj", sha256: input.sha256 })
  assert.deepStrictEqual(yield* invoke("objects.read", { ...read, offset: 1 }), {
    body: "YmM=",
    sha256: input.sha256,
    bytes: 3
  })
  yield* invoke("objects.read", read, "entry", { ...installation, id: randomUUID() }).pipe(
    expectFailure({ _tag: "Missing" })
  )
  const share = (live: boolean) =>
    invoke("objects.share", { ...read, options: { expiresAt: now + 60000, live } }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String, token: Schema.String })))
    )
  const fixed = yield* share(false)
  const live = yield* share(true)
  const redeem = (fragment: string, installed: ReadonlyArray<Installation> = [installation]) =>
    db.transaction((tx) =>
      sharing(
        { ...request, tx, installed },
        "share-redeem",
        { fragment },
        (app, id, _actions, type, follow) => resourceVersion(tx, app, id, type, now, follow)
      )
    )
  const reader = yield* redeem(live.token).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({
    session: Schema.String,
    actions: Schema.Array(Schema.String)
  }))))
  assert.deepStrictEqual(reader.actions, ["preview"])
  const second = yield* put(first.id)
  const checked = yield* db.transaction((tx) =>
    sharing(
      { ...request, tx, installed: [installation] },
      "share-access",
      { session: reader.session, check: true },
      (app, id, _actions, type, follow) => resourceVersion(tx, app, id, type, now, follow)
    )
  )
  assert.containsSubset(checked, { valid: true, file: { id: second.id } })
  assert.strictEqual(second.version, 2)
  yield* reserve().pipe(expectFailure({ _tag: "UploadError", reason: "QuotaExceeded" }))
  const wire = (operation: string, resource: string, payload: Schema.Json) =>
    db.transaction((tx) => installedStorageOperation({ ...request, tx }, installation, operation, resource, payload))
  assert.deepStrictEqual(yield* wire("storage.objects.reserve", "entry", { ...input, key: randomUUID() }), {
    storageFailure: "QuotaExceeded"
  })
  const link = yield* invoke("objects.read", { ...read, download: true }).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.Struct({ url: Schema.String })))
  )
  const fetched = yield* Effect.tryPromise(async () => Buffer.from(await (await fetch(link.url)).arrayBuffer()))
  assert.deepStrictEqual(fetched, body)
  yield* invoke("objects.read", { ...read, download: true }, "draft").pipe(expectFailure({ _tag: "Missing" }))
  yield* db.transaction((tx) =>
    storageOperation(
      { ...request, tx, actor: { ...actor, id: OwnerId.make(randomUUID()) } },
      installation,
      "storage.objects.read",
      "entry",
      { ...read, download: true }
    )
  ).pipe(expectFailure({ _tag: "Missing" }))
  const availability = (operation: string) =>
    db.transaction((tx) => storageAvailability({ ...request, tx }, installation, "entry", operation))
  assert.strictEqual((yield* availability("storage.objects.read"))._tag, "Available")
  const rows = yield* db.transaction((tx) => storageInventory({ ...request, tx }, "storage"))
  assert.containsSubset(rows[0], { principals: [{ principal: "Owner", used: 6, reserved: 0 }] })
  assert.strictEqual((yield* availability("storage.objects.reserve"))._tag, "QuotaExceeded")
  const ctx = yield* Effect.context<Database | StorageProvider | Credentials>()
  const session: typeof InstalledSession.Service = {
    installation: installation.id,
    name: "Receipts",
    actor,
    revision: 1,
    csrf: "test",
    invoke: (operation, resource, payload) =>
      wire(operation, resource, payload).pipe(
        Effect.flatMap(Schema.decodeUnknownEffect(Schema.Json)),
        Effect.provide(ctx),
        Effect.orDie
      ),
    check: () => Effect.die("unexpected check")
  }
  const upload = Effect.gen(function*() {
    const chunk = Buffer.alloc(5 * 1024 ** 2 + 1, 23)
    const proposal = { ...input, bytes: chunk.length, sha256: sha256Hex(chunk), key: randomUUID() }
    const stream = Stream.make(chunk.subarray(0, 12), chunk.subarray(12))
    const expired = Storage.uploadStream("draft", proposal, stream).pipe(
      Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(new Response(null, { status: 403 })))
    )
    yield* expired.pipe(expectFailure({ _tag: "StorageFailure", reason: "Expired" }))
    assert.strictEqual((yield* Storage.capacity("draft")).reserved, proposal.bytes)
    const result = yield* Storage.uploadStream("draft", proposal, stream)
    const signed = yield* Storage.download("draft", result.id)
    assert.strictEqual(signed.sha256, proposal.sha256)
    yield* Storage.remove("draft", result.id)
    yield* Storage.uploadStream("draft", { ...proposal, key: randomUUID() }, Stream.succeed(body)).pipe(
      expectFailure({ _tag: "StorageFailure", reason: "Integrity" })
    )
    assert.strictEqual((yield* Storage.capacity("draft")).reserved, 0)
  })

  assert.containsSubset(yield* invoke("objects.read", { capacity: true }), { used: 6, reserved: 0 })
  assert.containsSubset(yield* redeem(fixed.token), { file: { id: first.id } })
  assert.containsSubset(yield* redeem(live.token), { file: { id: second.id } })
  yield* redeem(live.token, []).pipe(expectFailure({ _tag: "Missing" }))
  yield* invoke("objects.share", { revoke: fixed.id })
  yield* redeem(fixed.token).pipe(expectFailure({ _tag: "Missing" }))
  const settings = ConfigProvider.layer(
    ConfigProvider.fromUnknown({
      SCAN_PROVIDER: "managed",
      PROCESSING_URL: "https://worker.example",
      PROCESSING_TOKEN: randomUUID()
    })
  )
  const scan = (consent: boolean, response: object) =>
    invoke("processing.run", { id: second.id, kind: "scan", consent }).pipe(
      Effect.provide(settings),
      Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(Response.json(response)))
    )
  yield* scan(false, { clean: true }).pipe(expectFailure({ _tag: "Forbidden" }))
  assert.containsSubset(yield* scan(true, {}), { state: "retry", attempts: 1 })
  yield* TestClock.adjust("1 second")
  assert.containsSubset(yield* scan(true, { clean: false }), { state: "rejected", attempts: 2 })
  const overview = yield* db.transaction((tx) => storageInventory({ ...request, tx }, "uploads"))
  const scanJob = overview.find((row) => "name" in row && row.name === "scan")
  assert.containsSubset(scanJob, { section: "Processing", state: "rejected", attempts: 2 })
  assert.notProperty(scanJob, "output")
  assert.isEmpty(
    yield* db.transaction((tx) =>
      storageInventory({ ...request, actor: { ...actor, id: OwnerId.make(randomUUID()) }, tx }, "uploads")
    )
  )
  yield* redeem(live.token).pipe(expectFailure({ _tag: "Missing" }))
  yield* invoke("objects.read", { id: second.id }).pipe(expectFailure({ _tag: "Missing" }))
  yield* invoke("objects.delete", read)
  assert.containsSubset(yield* invoke("objects.read", { capacity: true }), { used: 0, reserved: 0, retained: 3 })
  const inventory = yield* db.transaction((tx) => storageInventory({ ...request, tx }, "storage"))
  assert.containsSubset(inventory[0], { id: installation.id, retained: 3, bytes: 0, objects: 0 })
  yield* upload.pipe(Effect.provideService(InstalledSession, session))
  const original = yield* invoke("objects.reserve", { ...input, key: randomUUID() })
  const { id } = yield* Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))(original)
  yield* invoke("objects.write", { id, body: body.toString("base64") })
  yield* invoke("objects.publish", { id, consent: false }).pipe(
    Effect.provide(settings),
    expectFailure({ _tag: "Forbidden" })
  )
  const image = yield* Effect.promise(() =>
    sharp({ create: { width: 800, height: 400, channels: 3, background: "blue" } }).jpeg().toBuffer()
  )
  const reservation = yield* invoke("objects.reserve", {
    ...input,
    name: "photo.jpg",
    mediaType: "image/jpeg",
    bytes: image.length,
    sha256: sha256Hex(image),
    key: randomUUID()
  }, "draft")
  const transfer = yield* Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))(reservation)
  yield* invoke("objects.write", { ...transfer, body: image.toString("base64") }, "draft")
  const published = yield* invoke("objects.publish", { ...transfer, consent: false }, "draft")
  const source = yield* Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))(published)
  const metadata = yield* invoke("processing.run", { ...source, kind: "metadata", consent: false }, "draft")
  const parsed = yield* Schema.decodeUnknownEffect(
    Schema.Struct({ output: Schema.fromJsonString(Schema.Struct({ width: Schema.Int, height: Schema.Int })) })
  )(metadata)
  assert.deepStrictEqual(parsed.output, { width: 800, height: 400 })
  const thumbnail = invoke("processing.run", { ...source, kind: "thumbnail", consent: false }, "draft")
  const receipt = yield* thumbnail
  assert.deepStrictEqual(yield* thumbnail, receipt)
  const { output } = yield* Schema.decodeUnknownEffect(Schema.Struct({ output: Schema.String }))(receipt)
  const result = yield* invoke("objects.read", { id: output }, "draft")
  const file = yield* Schema.decodeUnknownEffect(Schema.Struct({ body: Schema.String }))(result)
  const info = yield* Effect.promise(() => sharp(Buffer.from(file.body, "base64")).metadata())
  assert.strictEqual(info.width, 512)
  yield* invoke("objects.delete", source, "draft")
  yield* invoke("objects.read", { id: output }, "draft").pipe(expectFailure({ _tag: "Missing" }))
})

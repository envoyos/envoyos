import { NodeHttpClient, NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { storageGroup } from "@envoyos/api/Storage"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { Forbidden } from "@envoyos/sdk/Errors"
import { ObjectId, OwnerId } from "@envoyos/sdk/Identifiers"
import type { Access } from "@envoyos/storage/Contract"
import { migrate, switchLocation } from "@envoyos/storage/maintenance/Migration"
import {
  expireTemporary,
  expireUploads,
  reclaimBlobs,
  releaseNative,
  sweepOrphans
} from "@envoyos/storage/maintenance/Reclaim"
import { reconcile } from "@envoyos/storage/maintenance/Reconciliation"
import { moves } from "@envoyos/storage/maintenance/Schema"
import { verifyFiles } from "@envoyos/storage/maintenance/Verification"
import { lookup, mutate, page, statistics } from "@envoyos/storage/Objects"
import { ProviderError, StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { charge, release } from "@envoyos/storage/uploads/Native"
import { checkUsage, usage } from "@envoyos/storage/uploads/Quota"
import { reserve } from "@envoyos/storage/uploads/Reservation"
import { blobs, collections, nativeObjects, objects, quotas, uploads } from "@envoyos/storage/uploads/Schema"
import { abort, complete, expire, sign, start, status } from "@envoyos/storage/uploads/Uploads"
import { expectFailure } from "@envoyos/testing/Failures"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Layer } from "effect"
import { FetchHttpClient, HttpBody, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder, HttpApiClient } from "effect/http-api"
import { TestClock } from "effect/testing"

import { createHash, randomUUID } from "node:crypto"
import sharp from "sharp"

import { checkObject } from "../../src/config/ObjectDestination.ts"
import { prepareUpload } from "../../src/modules/processing/Uploads.ts"
import { transfers } from "../../src/modules/storage/http.ts"
import { uploadsPage } from "../../src/modules/storage/Inventory.ts"
import { infrastructure } from "../../src/modules/workspace/Infrastructure.ts"
import { providers } from "../../src/modules/workspace/Providers.ts"
import { changeQuota, workloads } from "../../src/modules/workspace/Workloads.ts"
import { applicationStorage } from "../../src/platform/ApplicationStorage.ts"
import { ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { allAllocations } from "../fixtures/InstalledStorage.ts"
import { providerContract } from "../fixtures/Provider.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"
import { nativeReservation, wallpaperStorage } from "./WallpaperStorage.ts"

const owner = (): Access => ({
  app: "alpha",
  owner: OwnerId.make(randomUUID()),
  principal: randomUUID(),
  check: () => Effect.void
})
const proposal = (bytes: Uint8Array) => ({
  name: "file.bin",
  mediaType: "application/octet-stream",
  key: randomUUID(),
  bytes: bytes.length,
  sha256: createHash("sha256").update(bytes).digest("hex")
})
const body = new Uint8Array([1, 2, 3])

const send = Effect.fnUntraced(function*(url: string, bytes: Uint8Array) {
  const client = yield* HttpClient.HttpClient
  const response = yield* client.put(url, { body: HttpBody.uint8Array(bytes) })
  assert.strictEqual(response.status, 200)
}, Effect.provide(NodeHttpClient.layerNodeHttp))

// The owner transfer routes of `alpha` on a test server, with a client signed in as the owner it returns.
const withOwnerClient = Effect.fnUntraced(function*<A, E, R>(
  work: (
    session: {
      readonly client: HttpApiClient.ForApi<HttpApi.HttpApi<"workspace", ReturnType<typeof storageGroup<"alpha">>>>[
        "storage:alpha"
      ]
      readonly owner: OwnerId
    }
  ) => Effect.Effect<A, E, R>
) {
  const { runtime } = yield* Postgres
  const routes = transfers(["alpha"], "alpha")
  const server = HttpRouter.serve(
    HttpApiBuilder.layer(HttpApi.make("workspace").add(routes.group)).pipe(
      Layer.provide(routes.layer),
      Layer.provide(ownerSession(["alpha"]))
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(runtime),
    Layer.provideMerge(Credentials.optionalLayer),
    Layer.provideMerge(NodeServices.layer)
  )

  return yield* Effect.gen(function*() {
    const db = yield* Database
    const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
    const now = yield* Clock.currentTimeMillis
    const token = randomUUID()
    const [family] = yield* db.insert(families).values({
      subject: randomUUID(),
      digest: randomUUID(),
      kind: "owner",
      verified: now,
      expires: now + 600000
    }).returning()
    yield* db.insert(sessions).values({ host, app: "alpha", digest: sha256Base64Url(token), family: family.id })

    const client = yield* HttpApiClient.fromGroup(storageGroup("alpha"), {
      baseUrl: "http://" + host + "/alpha/storage",
      transformClient: HttpClient.mapRequest(HttpClientRequest.setHeaders({
        cookie: appCookie("alpha") + "=" + token,
        origin: "https://alpha.example.test",
        "x-csrf": proof(token, "alpha")
      }))
    }).pipe(Effect.provide(NodeHttpClient.layerNodeHttp))

    return yield* work({ client, owner: OwnerId.make(family.subject) })
  }).pipe(Effect.provide(server))
}, Effect.provide(FetchHttpClient.layer))

layer(Postgres.storage, { timeout: "90 seconds" })("Uploads", (it) => {
  it.effect("keeps wallpaper packages private and releases their quota on removal", () => wallpaperStorage)
  it.effect("reserves native quota before the provider write and settles it only while the key is unchanged", () =>
    nativeReservation)

  it.effect("reports storage reachability and missing provider options without disclosing configuration", () =>
    Effect.gen(function*() {
      const { runtime, connection } = yield* Postgres
      const marker = randomUUID()
      const inspect = (settings: Record<string, string>) =>
        infrastructure.pipe(
          Effect.provide(configured({ ...connection, ...settings })),
          Effect.provide([runtime, NodeServices.layer])
        )

      const rows = yield* inspect({ EMAIL_PROVIDER: "postmark", EMAIL_FROM: marker, SMS_PROVIDER: marker })

      assert.strictEqual(rows.find((row) => row.name === "Object storage")?.status, "Connected")
      assert.isNumber(rows.find((row) => row.name === "Object storage")?.lastSuccess)
      assert.strictEqual(rows.find((row) => row.name === "Telegram")?.status, "Off")
      assert.strictEqual(rows.find((row) => row.name === "Models")?.status, "Off")
      assert.strictEqual(rows.find((row) => row.name === "Inbox")?.status, "Connected")
      assert.strictEqual(rows.find((row) => row.name === "Email")?.detail, "Missing POSTMARK_TOKEN")
      assert.strictEqual(rows.find((row) => row.name === "SMS")?.status, "Invalid")
      assert.notInclude(JSON.stringify(rows), marker)
      assert.strictEqual(rows.find((row) => row.name === "Backups")?.status, "Off")
      const local = yield* inspect({ SCAN_PROVIDER: "clamav", GEOCODING_PROVIDER: "", PATH: "" })
      assert.containsSubset(local.find((row) => row.name === "Upload scanning"), {
        status: "Incomplete",
        detail: "Install clamscan on the server"
      })
      assert.strictEqual(local.find((row) => row.name === "OCR")?.status, "Off")
      assert.strictEqual(local.find((row) => row.name === "PDF")?.status, "Off")
      const previews = yield* inspect({ UPLOAD_PREVIEWS: "true", PATH: "" })
      assert.strictEqual(previews.find((row) => row.name === "OCR")?.status, "Off")
      assert.strictEqual(previews.find((row) => row.name === "PDF")?.status, "Incomplete")
      for (const settings of [{ UPLOAD_OCR: "true" }, { OCR_PROVIDER: "tesseract", PDF_PROVIDER: "local" }] as const) {
        const requested = yield* inspect({ ...settings, PATH: "" })
        assert.strictEqual(requested.find((row) => row.name === "OCR")?.status, "Incomplete")
        assert.strictEqual(requested.find((row) => row.name === "PDF")?.status, "Incomplete")
      }
      assert.strictEqual(local.find((row) => row.name === "Geocoding")?.status, "Off")
      const disabled = yield* inspect({ SCAN_PROVIDER: "" })
      assert.strictEqual(disabled.find((row) => row.name === "Upload scanning")?.status, "Off")

      for (
        const [settings, expected] of [
          [{}, "Off"],
          [{ EMAIL_PROVIDER: "off", RESEND_API_KEY: marker }, "Off"],
          [{ EMAIL_FROM: marker }, "Incomplete"],
          [{ EMAIL_FROM: marker, RESEND_API_KEY: marker }, "Configured"]
        ] as const
      ) {
        const services = yield* inspect(settings)

        assert.strictEqual(services.find((row) => row.name === "Email")?.status, expected)
      }
    }))
  it.effect("cleans up the disposable bucket probe even when its read fails verification", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const store = yield* StorageProvider
        const marker = randomUUID()
        const probe = checkObject("primary", marker)
        yield* probe
        yield* probe.pipe(
          Effect.provideService(StorageProvider, {
            ...store,
            verify: () => Effect.succeed({ size: 36, sha256: "incorrect" })
          }),
          expectFailure({ _tag: "ProviderCheckError", reason: "Rejected" })
        )
        assert.deepStrictEqual((yield* store.list("primary", "envoyos-probe/")).items, [])
      }).pipe(Effect.provide([runtime, NodeServices.layer]))
    }))
  it.effect("binds every storage capability to a method, key and length", () => providerContract)

  it.effect("requires clean uploads and publishes protected derivatives exactly once within quota", () =>
    Effect.gen(function*() {
      const { connection } = yield* Postgres
      const settings = configured({
        ...connection,
        SCAN_PROVIDER: "managed",
        PROCESSING_URL: "https://worker.example",
        PROCESSING_TOKEN: randomUUID(),
        UPLOAD_PREVIEWS: "true",
        UPLOAD_OCR: "true",
        OCR_PROVIDER: "google",
        GOOGLE_VISION_KEY: randomUUID()
      })
      const services = Layer.mergeAll(Credentials.optionalLayer, Database.layer, applicationStorage).pipe(
        Layer.provideMerge([NodeServices.layer, FetchHttpClient.layer, settings])
      )

      yield* Effect.gen(function*() {
        const db = yield* Database
        const access = owner()
        const provider = yield* StorageProvider
        const before = yield* db.$count(uploads)
        yield* reserve(access, proposal(body)).pipe(
          Effect.provideService(StorageProvider, { ...provider, locations: ["recovery"] }),
          expectFailure({ _tag: "ProviderError", reason: "Unavailable" })
        )

        assert.strictEqual(yield* db.$count(uploads), before)

        const actor = { ...access, principal: access.owner }
        const image = yield* Effect.promise(() =>
          sharp({ create: { width: 80, height: 50, channels: 3, background: "red" } }).jpeg().toBuffer()
        )
        const stage = Effect.fnUntraced(function*() {
          const request = { ...proposal(image), mediaType: "image/jpeg", collectionId: randomUUID(), temporary: true }
          const row = yield* start(actor, request)
          yield* send((yield* sign(actor, row.id, 1)).url, image)
          return row.id
        })
        const finish = (id: string, response: unknown) =>
          complete(actor, id, prepareUpload).pipe(Effect.provideService(FetchHttpClient.Fetch, (url) => {
            if (String(url) === "https://worker.example/scan") return Promise.resolve(Response.json(response))

            assert.strictEqual(String(url), "https://vision.googleapis.com/v1/images:annotate")
            return Promise.resolve(Response.json({ responses: [{ fullTextAnnotation: { text: "receipt" } }] }))
          }))
        const files = db.transaction((tx) =>
          Effect.flatMap(Clock.currentTimeMillis, (now) => page(tx, actor, now, { filter: undefined, limit: 100 }))
        ).pipe(Effect.map(({ items }) => items))
        const native = (yield* StorageProvider).product(actor.app)
        const blocked = native.put("image", image, "image/jpeg").pipe(
          Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(Response.json({ clean: false })))
        )
        yield* blocked.pipe(expectFailure({ _tag: "ProviderError", reason: "Denied" }))
        yield* native.head("image").pipe(expectFailure({ _tag: "ProviderError", reason: "Missing" }))

        const unsafe = yield* stage()

        yield* finish(unsafe, {}).pipe(expectFailure({ _tag: "ProviderError", reason: "Unavailable" }))
        assert.strictEqual((yield* status(actor, unsafe)).state, "pending")
        assert.isEmpty(yield* files)
        yield* finish(unsafe, { clean: false }).pipe(expectFailure({ _tag: "UploadError", reason: "Rejected" }))
        assert.strictEqual((yield* status(actor, unsafe)).state, "failed")
        assert.isEmpty(yield* files)

        const limit = (limitBytes: number) => db.update(quotas).set({ limitBytes }).where(eq(quotas.owner, actor.owner))
        const attempt = yield* stage()
        yield* limit(image.length)
        yield* finish(attempt, { clean: true }).pipe(expectFailure({ _tag: "UploadError", reason: "QuotaExceeded" }))
        assert.isEmpty(yield* files)

        yield* limit(1000000)
        const { id } = yield* finish(attempt, { clean: true })
        assert.deepStrictEqual(yield* finish(attempt, {}), { id })
        const gallery = yield* files
        assert.lengthOf(gallery, 3)
        const original = gallery.find((row) => row.id === id)!
        const generated = gallery.filter((row) => row.sourceId === id)
        assert.sameMembers(generated.map((row) => row.variant), ["auto-preview", "auto-ocr"])
        assert.strictEqual(generated.find((row) => row.variant === "auto-ocr")?.bytes, 7)
        assert.isTrue(generated.every((row) => row.collectionId === null && row.expiresAt === original.expiresAt))

        yield* mutate(actor, id, "delete", actor)
        assert.isEmpty(yield* files)
        assert.deepStrictEqual(yield* db.transaction((tx) => usage(tx, actor.app, actor.owner)), {
          stored: 0,
          reserved: 0
        })
      }).pipe(Effect.provide(services))
    }))

  it.effect(
    "accepts empty files without a scan and refuses files over the scan limit as unscannable",
    () =>
      Effect.gen(function*() {
        const { connection } = yield* Postgres
        const settings = configured({
          ...connection,
          SCAN_PROVIDER: "managed",
          PROCESSING_URL: "https://worker.example",
          PROCESSING_TOKEN: randomUUID()
        })
        const services = Layer.mergeAll(Credentials.optionalLayer, Database.layer, applicationStorage).pipe(
          Layer.provideMerge([NodeServices.layer, FetchHttpClient.layer, settings])
        )

        yield* Effect.gen(function*() {
          const db = yield* Database
          const actor = owner()
          yield* db.insert(quotas).values({ app: actor.app, owner: actor.owner, limitBytes: 64 * 1024 ** 2 })

          let scans = 0
          const finish = (id: string) =>
            complete(actor, id, prepareUpload).pipe(Effect.provideService(FetchHttpClient.Fetch, () => {
              scans++
              return Promise.resolve(Response.json({ clean: true }))
            }))

          const empty = new Uint8Array(0)
          const blank = yield* start(actor, proposal(empty))
          yield* send((yield* sign(actor, blank.id, 1)).url, empty)
          assert.deepStrictEqual(yield* finish(blank.id), { id: blank.objectId })
          assert.strictEqual(scans, 0)

          const bytes = new Uint8Array(16 * 1024 ** 2 + 1).fill(7)
          const large = yield* start(actor, proposal(bytes))
          for (const number of [1, 2, 3, 4]) {
            const { url } = yield* sign(actor, large.id, number)
            yield* send(url, bytes.subarray((number - 1) * large.partSize, number * large.partSize))
          }
          yield* finish(large.id).pipe(expectFailure({ _tag: "UploadError", reason: "Unscannable" }))
          assert.strictEqual((yield* status(actor, large.id)).state, "failed")
          assert.strictEqual(scans, 0)
        }).pipe(Effect.provide(services))
      }),
    30000
  )

  it.effect("resumes a copied blob, rolls back by digest and reclaims only old unreferenced keys", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const provider = yield* StorageProvider
        const actor = { ...owner(), app: "archiveproof" }
        const { id, objectId } = yield* start(actor, proposal(body))
        yield* send((yield* sign(actor, id, 1)).url, body)
        yield* complete(actor, id)
        const read = () => db.transaction((tx) => lookup(tx, actor, objectId, 0))
        const source = yield* read()
        assert.lengthOf(yield* migrate(actor.app, "archive", 0, false), 1)
        // The copy lands, then the switch stops before it is recorded.
        const interrupted = migrate(actor.app, "archive", 0, true).pipe(Effect.provideService(StorageProvider, {
          ...provider,
          copy: (...input) => provider.copy(...input).pipe(Effect.andThen(new ProviderError({ reason: "Unavailable" })))
        }))
        yield* interrupted.pipe(expectFailure({ _tag: "ProviderError", reason: "Unavailable" }))
        assert.deepStrictEqual(yield* read(), source)
        const [result] = yield* migrate(actor.app, "archive", 0, true)
        const archived = yield* read()
        assert.strictEqual(archived.location, "archive")
        assert.strictEqual((yield* provider.verify(archived.location, archived.key)).sha256, source.sha256)
        assert.lengthOf(yield* db.select().from(moves).where(eq(moves.blobId, result.blob)), 1)
        yield* switchLocation(result.move!, true)
        assert.deepStrictEqual(yield* read(), source)
        const staged = actor.app + "/staging/" + randomUUID()
        yield* provider.put(source.location, staged, body)
        yield* provider.put(source.location, actor.app + "/unmanaged", body)
        // The object store stamps keys with wall time, so the sweep runs past it, not past the test clock. The
        // listing sweep runs only in its weekly hour.
        const week = 7 * 86400000
        const future = Math.ceil(((yield* TestClock.withLive(Clock.currentTimeMillis)) + 9 * 86400000) / week) * week
        const clock = yield* Clock.Clock
        const later = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
          effect.pipe(Effect.provideService(Clock.Clock, {
            ...clock,
            currentTimeMillis: Effect.succeed(future),
            currentTimeMillisUnsafe: () => future
          }))
        const dry = yield* later(reconcile(actor.app))
        assert.strictEqual(dry.retired, 1)
        assert.strictEqual(dry.orphans, 1)
        yield* later(sweepOrphans(0, 500))
        yield* provider.head(source.location, staged).pipe(expectFailure({ _tag: "ProviderError", reason: "Missing" }))
        yield* provider.head(archived.location, archived.key).pipe(
          expectFailure({ _tag: "ProviderError", reason: "Missing" })
        )
        const again = yield* later(reconcile(actor.app))
        assert.strictEqual(again.orphans, 0)
        assert.strictEqual(again.missing, 0)
        assert.strictEqual((yield* provider.head(source.location, actor.app + "/unmanaged")).size, body.length)
        assert.strictEqual((yield* provider.verify(source.location, source.key)).sha256, source.sha256)
        const verify = verifyFiles(actor.app)
        assert.deepStrictEqual(yield* verify, { verified: 1, bytes: body.length })
        yield* provider.put(source.location, source.key, new Uint8Array([3, 2, 1]))
        const corrupt = yield* Effect.flip(verify)
        assert.strictEqual(corrupt._tag, "VerificationError")
        if (corrupt._tag === "VerificationError") {
          assert.strictEqual(corrupt.reason, "Checksum")
          assert.strictEqual(corrupt.blob, result.blob)
          assert.isFalse(JSON.stringify(corrupt).includes(source.key))
        }
        yield* provider.put(source.location, source.key, new Uint8Array([1]))
        yield* verify.pipe(expectFailure({ _tag: "VerificationError", reason: "Length" }))
        yield* provider.remove(source.location, source.key)
        yield* verify.pipe(expectFailure({ _tag: "VerificationError", reason: "Missing" }))
        assert.deepStrictEqual((yield* later(reconcile(actor.app))).missingIds, [result.blob])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("supersedes a rolled-back move when the blob is migrated again", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = { ...owner(), app: "remigration" }
        const upload = Effect.fnUntraced(function*(bytes: Uint8Array) {
          const attempt = yield* start(actor, proposal(bytes))
          yield* send((yield* sign(actor, attempt.id, 1)).url, bytes)
          return yield* complete(actor, attempt.id)
        })
        const location = (id: ObjectId) =>
          db.transaction((tx) => lookup(tx, actor, id, 0)).pipe(Effect.map((row) => row?.location))

        const first = yield* upload(body)
        const [moved] = yield* migrate(actor.app, "archive", 0, true)
        yield* switchLocation(moved.move!, true)
        const second = yield* upload(new Uint8Array([4, 5, 6]))

        const results = yield* migrate(actor.app, "archive", 0, true)
        assert.lengthOf(results, 2)
        assert.strictEqual(yield* location(first.id), "archive")
        assert.strictEqual(yield* location(second.id), "archive")
        const history = yield* db.select().from(moves).where(eq(moves.blobId, moved.blob))
        assert.sameMembers(history.map((move) => move.state), ["closed", "switched"])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("expires a temporary file before reclaiming the final physical reference", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const db = yield* Database
      const actor = { ...owner(), app: "temporary" }
      const attempt = yield* start(actor, { ...proposal(body), temporary: true })
      yield* send((yield* sign(actor, attempt.id, 1)).url, body)
      const { id } = yield* complete(actor, attempt.id)
      const [row] = yield* db.select().from(objects).where(eq(objects.id, id))
      assert.isUndefined(yield* db.transaction((tx) => lookup(tx, actor, id, row.expiresAt!)))
      const clock = yield* Clock.Clock
      const files = (yield* providers([actor.app])).find((source) => source.kind === "file")!
      const [original] = yield* files.enumerate(undefined, 1)
      yield* mutate(actor, id, { collectionId: randomUUID() })
      const [moved] = yield* files.enumerate(undefined, 1)
      assert.isAbove(moved.revision, original.revision)

      const abandoned = yield* start(actor, proposal(new Uint8Array([7])))
      const deadline = Math.max(row.expiresAt!, abandoned.expiresAt)
      const held = yield* db.transaction((tx) => usage(tx, actor.app, actor.owner)).pipe(
        Effect.provideService(Clock.Clock, {
          ...clock,
          currentTimeMillis: Effect.succeed(deadline),
          currentTimeMillisUnsafe: () => deadline
        })
      )
      assert.deepStrictEqual(held, { stored: 0, reserved: 0 })

      const expiry = Effect.all([expireTemporary(deadline, 500), expireUploads(deadline, 500)]).pipe(
        Effect.provideService(Clock.Clock, {
          ...clock,
          currentTimeMillis: Effect.succeed(deadline),
          currentTimeMillisUnsafe: () => deadline
        })
      )
      yield* expiry
      const [deleted] = yield* files.enumerate(undefined, 1)
      assert.isTrue(deleted.deleted)
      assert.isAbove(deleted.revision, moved.revision)
      const [cleaned] = yield* db.select().from(uploads).where(eq(uploads.id, abandoned.id))
      assert.strictEqual(cleaned.state, "expired")
      assert.isNotNull(cleaned.cleanedAt)
      const totals = () => db.transaction((tx) => statistics(tx, actor))
      assert.strictEqual((yield* totals()).reclaimable, body.length)
      yield* reclaimBlobs(deadline + 1, 500)
      assert.strictEqual((yield* totals()).reclaimable, 0)
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("releases a native reservation left pending by a crashed write", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const provider = yield* StorageProvider
        const app = "crashed"
        const actor = OwnerId.make(randomUUID())
        const native = provider.product(app)
        const now = yield* Clock.currentTimeMillis
        const reserve = (key: string, reservedAt: number) =>
          db.insert(nativeObjects).values({ app, owner: actor, key, bytes: 4, state: "pending", reservedAt })

        yield* native.put("notes/stale.txt", new Uint8Array([1, 2, 3, 4]), "text/plain")
        yield* reserve("notes/stale.txt", now - 2 * 3600000)
        yield* reserve("notes/writing.txt", now)

        yield* releaseNative(now - 3600000, 500)

        const rows = yield* db.select({ key: nativeObjects.key }).from(nativeObjects).where(
          eq(nativeObjects.app, app)
        )
        assert.deepStrictEqual(rows, [{ key: "notes/writing.txt" }])
        yield* native.head("notes/stale.txt").pipe(expectFailure({ _tag: "ProviderError", reason: "Missing" }))
        assert.deepStrictEqual(yield* db.transaction((tx) => usage(tx, app, actor)), { stored: 0, reserved: 4 })
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("keeps quota usage equal to the stored bytes", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = { ...owner(), app: "counted" }
        const upload = Effect.fnUntraced(function*(bytes: Uint8Array) {
          const attempt = yield* start(actor, proposal(bytes))
          yield* send((yield* sign(actor, attempt.id, 1)).url, bytes)
          return (yield* complete(actor, attempt.id)).id
        })
        const counter = db.select({ stored: quotas.storedBytes }).from(quotas).where(
          and(eq(quotas.app, actor.app), eq(quotas.owner, actor.owner))
        ).pipe(Effect.map(([row]) => row.stored))
        const native = { app: actor.app, owner: actor.owner, key: "notes/one.txt" }

        const first = yield* upload(new Uint8Array([1, 2, 3]))
        yield* upload(new Uint8Array([4, 5, 6, 7]))
        yield* mutate(actor, first, "delete")
        assert.strictEqual(yield* counter, 4)

        yield* charge(db, native, 5, Effect.void, Effect.void)
        assert.strictEqual(yield* counter, 9)
        assert.deepStrictEqual(yield* db.transaction((tx) => usage(tx, actor.app, actor.owner)), {
          stored: 9,
          reserved: 0
        })

        yield* release(db, native, Effect.void)
        assert.strictEqual(yield* counter, 4)

        yield* db.update(quotas).set({ storedBytes: 100 }).where(
          and(eq(quotas.app, actor.app), eq(quotas.owner, actor.owner))
        )
        // The check samples ten scopes at random, so it runs until it reaches this one.
        const repaired = yield* Effect.andThen(checkUsage(0, 500), counter).pipe(
          Effect.repeat({ until: (stored) => stored === 4, times: 200 })
        )
        assert.strictEqual(repaired, 4)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("checks the target collection's media types, byte limit and retention on move", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        const upload = Effect.fnUntraced(function*(bytes: Uint8Array, mediaType: string) {
          const attempt = yield* start(actor, { ...proposal(bytes), mediaType })
          yield* send((yield* sign(actor, attempt.id, 1)).url, bytes)
          return (yield* complete(actor, attempt.id)).id
        })
        const collectionId = randomUUID()
        const retentionMs = 3600000
        yield* db.insert(collections).values({
          app: actor.app,
          owner: actor.owner,
          id: collectionId,
          mediaTypes: ["application/pdf"],
          limitBytes: 1024,
          retentionMs
        })

        const binary = yield* upload(body, "application/octet-stream")
        yield* mutate(actor, binary, { collectionId }).pipe(expectFailure({ _tag: "UploadError", reason: "Invalid" }))

        const large = yield* upload(new Uint8Array(2048).fill(1), "application/pdf")
        yield* mutate(actor, large, { collectionId }).pipe(
          expectFailure({ _tag: "UploadError", reason: "QuotaExceeded" })
        )

        const small = yield* upload(body, "application/pdf")
        const before = yield* Clock.currentTimeMillis
        assert.deepStrictEqual(yield* mutate(actor, small, { collectionId }), { ok: true })
        const [moved] = yield* db.select().from(objects).where(eq(objects.id, small))
        assert.strictEqual(moved.collectionId, collectionId)
        assert.isAtLeast(moved.expiresAt!, before + retentionMs)
        assert.isAtMost(moved.expiresAt!, (yield* Clock.currentTimeMillis) + retentionMs)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("serializes quota reservations, scopes retries and frees abandoned bytes once", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        const { app, owner: id } = actor
        yield* db.insert(quotas).values({ app, owner: id, limitBytes: body.length })

        const requests = [proposal(body), proposal(body)]
        const outcomes = yield* Effect.forEach(requests, (input) =>
          start(actor, input).pipe(
            Effect.catchTag("UploadError", (error) => Effect.succeed(error.reason))
          ), { concurrency: 2 })
        const winner = outcomes.findIndex((value) => typeof value !== "string")
        assert.strictEqual(outcomes[1 - winner], "QuotaExceeded")

        const operator = {
          actor: { kind: "owner" as const, id, fresh: true },
          apps: [app],
          now: 0,
          traceId: randomUUID(),
          origin: "https://api.os.localhost"
        }
        const inspect = db.transaction((tx) => workloads().pipe(asRequest({ ...operator, tx })))
        const allocation = yield* allAllocations(operator)
        assert.containsSubset(allocation.find((row) => row.id === app), {
          principals: [
            { principal: "Owner", used: 0, reserved: 0 },
            { principal: "Uploader 1", used: 0, reserved: body.length }
          ]
        })
        const [current] = yield* inspect
        assert.deepStrictEqual(current.storage, { stored: 0, reserved: body.length, limit: body.length })
        const resize = (limit: number, previous: number, fresh = true) =>
          db.transaction((tx) =>
            changeQuota({ app, previous, limit }).pipe(
              asRequest({ ...operator, tx, actor: { ...operator.actor, fresh } })
            )
          )
        yield* resize(1, body.length).pipe(expectFailure({ _tag: "QuotaConflict" }))
        yield* resize(20, body.length, false).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
        assert.strictEqual((yield* resize(10, body.length)).limit, 10)
        yield* resize(20, body.length).pipe(expectFailure({ _tag: "QuotaConflict" }))
        assert.strictEqual((yield* inspect)[0].storage.limit, 10)

        const request = requests[winner]
        const attempt = yield* start(actor, request)
        assert.deepStrictEqual(attempt, outcomes[winner])
        yield* start(actor, { ...request, name: "other" }).pipe(
          expectFailure({ _tag: "UploadError", reason: "Conflict" })
        )
        yield* status({ ...actor, principal: randomUUID() }, attempt.id).pipe(expectFailure({ _tag: "Missing" }))

        const drop = { ...actor, dropId: randomUUID() }
        yield* start(drop, { ...request, collectionId: randomUUID() }).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* start(drop, { ...request, previousId: ObjectId.make(randomUUID()) }).pipe(
          expectFailure({ _tag: "Forbidden" })
        )

        yield* abort(actor, attempt.id)
        yield* abort(actor, attempt.id)
        const restarted = yield* start(actor, request)
        assert.notStrictEqual(restarted.id, attempt.id)
        assert.strictEqual(restarted.state, "pending")
        yield* abort(actor, restarted.id)

        const retry = yield* start(actor, requests[1 - winner])
        const clock = yield* Clock.Clock
        const deadline = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
          effect.pipe(Effect.provideService(Clock.Clock, {
            ...clock,
            currentTimeMillis: Effect.succeed(retry.expiresAt),
            currentTimeMillisUnsafe: () => retry.expiresAt
          }))
        assert.deepStrictEqual(yield* deadline(db.transaction((tx) => usage(tx, app, id))), { stored: 0, reserved: 0 })
        const replacement = yield* deadline(start(actor, requests[1 - winner]))
        assert.notStrictEqual(replacement.id, retry.id)
        assert.strictEqual(replacement.state, "pending")
        yield* abort(actor, replacement.id)

        assert.strictEqual((yield* deadline(status(actor, retry.id))).state, "expired")
        const [expired] = yield* db.select().from(uploads).where(eq(uploads.id, retry.id))
        assert.strictEqual(expired.state, "expired")
        assert.isNotNull(expired.cleanedAt)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("pages held uploads newest first with a cursor until the last page", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        yield* db.insert(quotas).values({ app: actor.app, owner: actor.owner, limitBytes: 1000 })
        yield* Effect.forEach(Array.from({ length: 120 }), () => start(actor, proposal(body)), { discard: true })

        const operator = {
          actor: { kind: "owner" as const, id: actor.owner, fresh: true },
          apps: [actor.app],
          now: 0,
          traceId: randomUUID(),
          origin: "https://api.os.localhost"
        }
        const read = (before: string | undefined) =>
          db.transaction((tx) => uploadsPage(before).pipe(asRequest({ ...operator, tx })))
        const first = yield* read(undefined)
        const second = yield* read(first.next ?? undefined)

        assert.strictEqual(first.items.length, 100)
        assert.isNotNull(first.next)
        assert.strictEqual(second.items.length, 20)
        assert.isNull(second.next)
        assert.strictEqual(new Set([...first.items, ...second.items].map((item) => item.id)).size, 120)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("answers a wrong digest with a typed rejection and a changed request with a conflict", () =>
    withOwnerClient(Effect.fnUntraced(function*({ client }) {
      const request = proposal(body)
      const { id } = yield* client.start({ payload: request })
      yield* send((yield* client.sign({ params: { id }, payload: { number: 1 } })).url, body.slice().reverse())

      const rejected = yield* Effect.flip(client.complete({ params: { id }, payload: {} }))
      assert.strictEqual(rejected._tag, "UploadRejected")
      if (rejected._tag === "UploadRejected") assert.strictEqual(rejected.reason, "Integrity")

      const held = proposal(body)
      yield* client.start({ payload: held })
      const conflict = yield* Effect.flip(client.start({ payload: { ...held, name: "other.bin" } }))
      assert.strictEqual(conflict._tag, "Conflict")
    })))

  it.effect("lists a collection a page at a time, newest version of each file only", () =>
    withOwnerClient(Effect.fnUntraced(function*({ client, owner }) {
      const db = yield* Database
      const collectionId = randomUUID()
      const [blob] = yield* db.insert(blobs).values({
        id: randomUUID(),
        app: "alpha",
        owner,
        bytes: 3,
        sha256: "a".repeat(64),
        location: "primary",
        key: "alpha/objects/" + randomUUID(),
        createdAt: 0
      }).returning()
      const file = (createdAt: number, previous?: typeof objects.$inferSelect) => {
        const id = ObjectId.make(randomUUID())

        return db.insert(objects).values({
          id,
          app: "alpha",
          owner,
          blobId: blob.id,
          bytes: 3,
          sha256: blob.sha256,
          name: "file.txt",
          mediaType: "text/plain",
          collectionId,
          rootId: previous?.rootId ?? id,
          previousId: previous?.id ?? null,
          version: (previous?.version ?? 0) + 1,
          createdAt
        }).returning().pipe(Effect.map(([row]) => row))
      }
      const first = yield* file(1)
      yield* file(2, first)
      yield* Effect.forEach(Array.from({ length: 100 }, (_, i) => i + 3), (at) => file(at), { discard: true })

      const one = yield* client.collection({ params: { id: collectionId }, query: {} })
      const two = yield* client.collection({ params: { id: collectionId }, query: { before: one.next! } })

      assert.lengthOf(one.items, 100)
      assert.lengthOf(two.items, 1)
      assert.isNull(two.next)
      assert.notInclude([...one.items, ...two.items].map((item) => item.id), first.id)
    })))

  it.effect("keeps the verified copy through a failed commit and signed staging replays", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres

    yield* Effect.gen(function*() {
      const db = yield* Database
      const provider = yield* StorageProvider
      const actor = owner()
      const input = proposal(body)
      const { id, objectId } = yield* start(actor, input)
      const { url } = yield* sign(actor, id, 1)
      yield* send(url, body)

      const revoked: Access = {
        ...actor,
        check: (_, mode) => mode === "complete" ? Effect.fail(new Forbidden()) : Effect.void
      }
      yield* complete(revoked, id).pipe(expectFailure({ _tag: "Forbidden" }))
      assert.lengthOf(yield* db.select().from(objects).where(eq(objects.id, objectId)), 0)
      yield* send(url, body.slice().reverse())
      assert.deepStrictEqual(yield* complete(actor, id), { id: objectId })
      assert.deepStrictEqual(yield* complete(actor, id), { id: objectId })
      yield* send(url, body.slice().reverse())

      const [blob] = yield* db.select().from(blobs).where(eq(blobs.owner, actor.owner))
      assert.strictEqual((yield* provider.verify(blob.location, blob.key)).sha256, input.sha256)
      assert.deepStrictEqual(yield* db.transaction((tx) => usage(tx, actor.app, actor.owner)), {
        stored: body.length,
        reserved: 0
      })

      const bad = yield* start(actor, proposal(body))
      yield* send((yield* sign(actor, bad.id, 1)).url, body.slice().reverse())
      yield* complete(actor, bad.id).pipe(expectFailure({ _tag: "UploadError", reason: "Integrity" }))
      assert.strictEqual((yield* status(actor, bad.id)).state, "failed")
      assert.lengthOf(yield* db.select().from(objects).where(eq(objects.id, bad.objectId)), 0)
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("shares a blob only within its owner and app, preserving version and source identities", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const actor = owner()
        const upload = Effect.fnUntraced(
          function*(access: Access, links: { previousId?: ObjectId; sourceId?: ObjectId; variant?: string } = {}) {
            const { id } = yield* start(access, { ...proposal(body), ...links })
            yield* send((yield* sign(access, id, 1)).url, body)
            const published = yield* complete(access, id)
            const [row] = yield* db.select().from(objects).where(eq(objects.id, published.id))
            return row
          }
        )

        const first = yield* upload(actor)
        const second = yield* upload(actor, { previousId: first.id })
        const preview = yield* upload(actor, { sourceId: second.id, variant: "thumbnail" })
        assert.strictEqual(second.rootId, first.id)
        assert.strictEqual(second.version, 2)
        assert.strictEqual(second.previousId, first.id)
        assert.strictEqual(preview.sourceId, second.id)
        assert.strictEqual(preview.variant, "thumbnail")
        assert.strictEqual(preview.blobId, first.blobId)
        assert.strictEqual(second.blobId, first.blobId)
        assert.lengthOf(yield* db.select().from(blobs).where(eq(blobs.owner, actor.owner)), 1)
        assert.notStrictEqual((yield* upload(owner())).blobId, first.blobId)
        assert.notStrictEqual((yield* upload({ ...actor, app: "beta" })).blobId, first.blobId)
        yield* upload(owner(), { previousId: second.id }).pipe(expectFailure({ _tag: "Missing" }))
        yield* upload(actor, { previousId: first.id }).pipe(expectFailure({ _tag: "Conflict" }))

        yield* mutate(actor, second.id, "delete")
        const read = (id: ObjectId) => db.transaction((tx) => lookup(tx, actor, id, 0))
        assert.isUndefined(yield* read(second.id))
        assert.strictEqual((yield* read(first.id)).version, 1)
        assert.strictEqual((yield* read(preview.id)).sourceId, second.id)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect(
    "resumes out-of-order parts and recovers a lost multipart completion response",
    () => Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        const provider = yield* StorageProvider
        const actor = owner()
        const bytes = new Uint8Array(10 * 1024 ** 2 + 1)
        bytes[0] = 99
        const { id, partSize, objectId } = yield* start(actor, proposal(bytes))
        const write = Effect.fnUntraced(function*(number: number) {
          const { url } = yield* sign(actor, id, number)
          yield* send(url, bytes.subarray((number - 1) * partSize, number * partSize))
        })

        yield* Effect.all([write(3), write(1)], { concurrency: 2 })
        assert.deepStrictEqual((yield* status(actor, id)).received, [1, 3])
        yield* complete(actor, id).pipe(expectFailure({ _tag: "UploadError", reason: "Incomplete" }))
        yield* sign(actor, id, 4).pipe(expectFailure({ _tag: "UploadError", reason: "Invalid" }))
        yield* write(2)

        const interrupted = complete(actor, id).pipe(Effect.provideService(StorageProvider, {
          ...provider,
          complete: (...args) =>
            provider.complete(...args).pipe(Effect.andThen(Effect.fail(new ProviderError({ reason: "Unavailable" }))))
        }))
        yield* interrupted.pipe(expectFailure({ _tag: "ProviderError", reason: "Unavailable" }))
        assert.deepStrictEqual((yield* status(actor, id)).received, [1, 2, 3])
        assert.deepStrictEqual(yield* complete(actor, id), { id: objectId })

        const drop = { ...actor, dropId: randomUUID() }
        const deniedUpload = yield* start(drop, proposal(bytes))
        for (const number of [1, 2, 3]) {
          const { url } = yield* sign(drop, deniedUpload.id, number)
          yield* send(url, bytes.subarray((number - 1) * partSize, number * partSize))
        }
        const revoked: Access = {
          ...drop,
          check: (_, mode) => mode === "complete" ? Effect.fail(new Forbidden()) : Effect.void
        }
        yield* complete(revoked, deniedUpload.id).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* expire(deniedUpload.id, deniedUpload.expiresAt)
        assert.isUndefined(yield* db.transaction((tx) => lookup(tx, actor, deniedUpload.objectId, 0)))
        assert.strictEqual((yield* db.transaction((tx) => usage(tx, actor.app, actor.owner))).reserved, 0)

        const abandoned = yield* start(actor, proposal(bytes))
        yield* sign(actor, abandoned.id, 1)
        yield* abort(actor, abandoned.id)
        const pending = yield* provider.pending(provider.primary, "alpha/staging/")
        assert.lengthOf(pending.items, 0)
      }).pipe(Effect.provide(runtime))
    }),
    30000
  )
})

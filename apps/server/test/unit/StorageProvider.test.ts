import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { filesystemArchive } from "@envoyos/storage/provider/FilesystemArchive"
import { localFiles } from "@envoyos/storage/provider/LocalFiles"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { expectFailure } from "@envoyos/testing/Failures"
import { ConfigProvider, Effect, FileSystem, Layer, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomBytes, randomUUID } from "node:crypto"

const endpoint = "https://test.r2.cloudflarestorage.com"
const location = {
  id: "r2",
  bucket: "workspace-test",
  endpoint,
  forcePathStyle: true,
  region: "auto",
  accessKeyId: randomUUID(),
  secretAccessKey: randomUUID()
}

const configured = (settings: ReadonlyArray<typeof location>) => StorageProvider.layer.pipe(Layer.provide([
  ConfigProvider.layer(ConfigProvider.fromUnknown({ STORAGE_FILE: "test" })),
  FileSystem.layerNoop({ readFileString: () => Effect.succeed(JSON.stringify(settings)) })
]))

it.effect("signs R2 requests for the configured bucket and isolates locations by prefix", () =>
  Effect.gen(function*() {
    const storage = yield* StorageProvider
    const url = new URL(yield* storage.signWrite(storage.primary, "alpha/staging/example", 7))
    const second = new URL(yield* storage.signWrite("archive", "alpha/staging/example", 7))

    assert.strictEqual(url.origin, endpoint)
    assert.strictEqual(url.pathname, "/workspace-test/r2/alpha/staging/example")
    assert.strictEqual(second.pathname, "/workspace-test/archive/alpha/staging/example")
    assert.strictEqual(url.searchParams.get("X-Amz-Expires"), "300")
    assert.strictEqual((yield* Effect.flip(storage.signWrite("archive", "../r2/example", 7))).reason, "Invalid")

    const download = (seconds: number) =>
      storage.product("tide").download("media.png", seconds).pipe(
        Effect.map((signed) => new URL(signed).searchParams.get("X-Amz-Expires"))
      )

    assert.strictEqual(yield* download(86400), "300")
    assert.strictEqual(yield* download(0.5), "1")
  }).pipe(Effect.provide(configured([location, { ...location, id: "archive" }]))).pipe(
    Effect.provide(FetchHttpClient.layer)
  ))

it.effect("rejects ambiguous or insecure storage configuration without printing credentials", () =>
  Effect.gen(function*() {
    const load = (entries: ReadonlyArray<typeof location>) =>
      Effect.flip(Effect.void.pipe(Effect.provide(configured(entries))))

    assert.strictEqual((yield* load([location, location]))._tag, "ProviderError")
    const insecure = yield* load([{ ...location, endpoint: "http://public.example" }])
    assert.strictEqual(insecure._tag, "ProviderError")
    assert.isFalse(JSON.stringify(insecure).includes(location.secretAccessKey))
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("selects S3 virtual hosts and MinIO or R2 path signing separately from backup storage", () =>
  Effect.gen(function*() {
    for (const provider of ["s3", "minio", "r2"]) {
      const settings = ConfigProvider.fromUnknown({
        STORAGE_PROVIDER: provider,
        STORAGE_BUCKET: location.bucket,
        STORAGE_ACCESS_KEY_ID: location.accessKeyId,
        STORAGE_SECRET_ACCESS_KEY: location.secretAccessKey,
        ...(provider === "s3" ? {} : { STORAGE_ENDPOINT: endpoint }),
        BACKUP_PROVIDER: "r2",
        BACKUP_ENDPOINT: endpoint,
        BACKUP_BUCKET: "independent-archive",
        BACKUP_ACCESS_KEY_ID: randomUUID(),
        BACKUP_SECRET_ACCESS_KEY: randomUUID()
      })

      yield* Effect.gen(function*() {
        const storage = yield* StorageProvider
        const url = new URL(yield* storage.product("tide").download("media.png", 60))

        assert.strictEqual(
          url.origin,
          provider === "s3" ? "https://workspace-test.s3.us-east-1.amazonaws.com" : endpoint
        )
        assert.strictEqual(
          url.pathname,
          (provider === "s3" ? "" : "/workspace-test") + "/primary/products/tide/media.png"
        )
        assert.isTrue(storage.isolatedBucket("recovery"))
        assert.deepStrictEqual(storage.locations, ["primary"])
      }).pipe(
        Effect.provide(
          StorageProvider.layer.pipe(Layer.provide([ConfigProvider.layer(settings), FileSystem.layerNoop({})]))
        )
      )
    }
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("reports a second publication of an archived key as Exists", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const archive = yield* filesystemArchive.pipe(
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ BACKUP_DIRECTORY: root })))
    )
    const body = Stream.succeed(new TextEncoder().encode("snapshot"))

    yield* archive.publish("blobs/digest", body)
    yield* archive.publish("blobs/digest", body).pipe(expectFailure({ _tag: "ProviderError", reason: "Exists" }))
    assert.deepStrictEqual(yield* archive.head("blobs/digest"), { size: 8 })
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("verifies a local transfer grant in another process built from the same vault key", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const ring = JSON.stringify({ current: "one", keys: { one: randomBytes(32).toString("hex") } })
    yield* fs.writeFileString(root + "/vault.json", ring)
    const settings = ConfigProvider.layer(ConfigProvider.fromUnknown({ VAULT_FILE: root + "/vault.json" }))

    const signer = yield* localFiles(root + "/files").pipe(Effect.provide(settings))
    const verifier = yield* localFiles(root + "/files").pipe(Effect.provide(settings))
    const url = new URL(yield* signer.sign("alpha/staging/upload", 7))

    const grant = yield* verifier.authorize(url.searchParams.get("grant")!, "PUT")
    assert.deepInclude(grant, { method: "PUT", key: "alpha/staging/upload", size: 7 })
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)).pipe(Effect.provide(FetchHttpClient.layer)))

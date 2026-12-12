import { assert, it } from "@effect/vitest"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { randomUUID } from "node:crypto"

const endpoint = "https://test.r2.cloudflarestorage.com"
const location = {
  id: "r2",
  bucket: "envoyos-test",
  endpoint,
  forcePathStyle: true,
  region: "auto",
  accessKeyId: randomUUID(),
  secretAccessKey: randomUUID()
}

const configured = (settings: ReadonlyArray<typeof location>) => StorageProvider.layer.pipe(Layer.provide([
  ConfigProvider.layer(ConfigProvider.fromUnknown({ ENVOYOS_STORAGE_FILE: "test" })),
  FileSystem.layerNoop({ readFileString: () => Effect.succeed(JSON.stringify(settings)) })
]))

it.effect("signs R2 requests for the configured bucket and isolates locations by prefix", () =>
  Effect.gen(function*() {
    const storage = yield* StorageProvider
    const url = new URL(yield* storage.signWrite(storage.primary, "alpha/staging/example", 7))
    const second = new URL(yield* storage.signWrite("archive", "alpha/staging/example", 7))

    assert.strictEqual(url.origin, endpoint)
    assert.strictEqual(url.pathname, "/envoyos-test/r2/alpha/staging/example")
    assert.strictEqual(second.pathname, "/envoyos-test/archive/alpha/staging/example")
    assert.strictEqual(url.searchParams.get("X-Amz-Expires"), "300")
    assert.strictEqual((yield* Effect.flip(storage.signWrite("archive", "../r2/example", 7))).reason, "Invalid")
  }).pipe(Effect.provide(configured([location, { ...location, id: "archive" }]))))

it.effect("rejects ambiguous or insecure storage configuration without printing credentials", () =>
  Effect.gen(function*() {
    const load = (entries: ReadonlyArray<typeof location>) =>
      Effect.flip(Effect.void.pipe(Effect.provide(configured(entries))))

    assert.strictEqual((yield* load([location, location]))._tag, "ProviderError")
    const insecure = yield* load([{ ...location, endpoint: "http://public.example" }])
    assert.strictEqual(insecure._tag, "ProviderError")
    assert.isFalse(JSON.stringify(insecure).includes(location.secretAccessKey))
  }))

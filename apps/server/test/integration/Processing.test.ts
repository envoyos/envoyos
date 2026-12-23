/**
 * Tests file scanning, previews, geocoding and public asset delivery.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"
import sharp from "sharp"

import { ProcessingSettings } from "../../src/config/ProcessingSettings.ts"
import { publicAsset } from "../../src/modules/processing/Delivery.ts"
import { preview, scan } from "../../src/modules/processing/Files.ts"
import { geocode } from "../../src/modules/processing/Geocoding.ts"
import { local } from "../../src/modules/processing/Transport.ts"
import { recordingFetch } from "../fixtures/Fetch.ts"

const settings = (values: Record<string, string>) =>
  ProcessingSettings.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(values))))

it.effect("requires positive scanner clearance and never follows a redirect with file bytes", () =>
  Effect.gen(function*() {
    let body: unknown
    const { fetch, requests } = recordingFetch(() => Response.json(body))
    const check = (answer: unknown) => {
      body = answer
      return scan(Buffer.from("sample")).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch))
    }

    yield* check({ clean: true })
    assert.strictEqual((yield* Effect.flip(check({ clean: false }))).reason, "Infected")
    assert.strictEqual((yield* Effect.flip(check({ status: "ok" }))).reason, "Unavailable")
    assert.deepStrictEqual(
      requests.map((request) => [request.url, request.redirect]),
      Array.from({ length: 3 }, () => ["https://worker.example/scan", "error"])
    )
  }).pipe(Effect.provide([
    NodeServices.layer,
    FetchHttpClient.layer,
    settings({
      SCAN_PROVIDER: "managed",
      PROCESSING_URL: "https://worker.example",
      PROCESSING_TOKEN: randomUUID()
    })
  ])))

it.effect("reports a disabled provider or missing tool as unconfigured instead of retryable", () =>
  Effect.gen(function*() {
    const reason = <A, R>(effect: Effect.Effect<A, { readonly reason: unknown }, R>, values: Record<string, string>) =>
      Effect.flip(effect).pipe(
        Effect.map((error) => error.reason),
        Effect.provide(settings(values))
      )
    const bytes = Buffer.from("sample")

    for (const values of [{}, { SCAN_PROVIDER: "" }, { SCAN_PROVIDER: "off" }]) {
      assert.strictEqual(yield* reason(scan(bytes), values), "Unconfigured")
    }
    for (const values of [{}, { GEOCODING_PROVIDER: "" }, { GEOCODING_PROVIDER: "off" }]) {
      assert.strictEqual(yield* reason(geocode("1 Main Street"), values), "Unconfigured")
    }
    assert.strictEqual(yield* reason(local("envoyos-missing-processor", [], bytes), {}), "Unconfigured")
    assert.strictEqual(yield* reason(preview("thumbnail", bytes), {}), "InvalidInput")
  }).pipe(Effect.provide([NodeServices.layer, FetchHttpClient.layer])))

it.effect("strips image metadata and scales previews proportionally", () =>
  Effect.gen(function*() {
    const source = yield* Effect.promise(() =>
      sharp({ create: { width: 1024, height: 256, channels: 3, background: "red" } }).withMetadata().jpeg().toBuffer()
    )
    const bytes = yield* preview("thumbnail", source)
    const image = yield* Effect.promise(() => sharp(bytes).metadata())

    assert.strictEqual(image.format, "png")
    assert.strictEqual(image.width, 512)
    assert.strictEqual(image.height, 128)
    assert.isUndefined(image.exif)
  }).pipe(
    Effect.provide([NodeServices.layer, FetchHttpClient.layer, settings({})])
  ))

it.effect("keeps signed object URLs off public CDN hosts", () =>
  Effect.gen(function*() {
    const url = "https://storage.example/photos/one.png"
    assert.strictEqual(yield* publicAsset(url), "https://cdn.example/photos/one.png")
    assert.strictEqual((yield* Effect.flip(publicAsset(url + "?signature=" + randomUUID()))).reason, "Denied")
  }).pipe(
    Effect.provide(settings({ CDN_PROVIDER: "cloudflare", CDN_ORIGIN: "https://cdn.example" }))
  ))

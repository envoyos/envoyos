import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect } from "effect"
import { FetchHttpClient } from "effect/http"
import { randomUUID } from "node:crypto"
import sharp from "sharp"

import { publicAsset } from "../../src/modules/processing/Delivery.ts"
import { preview, scan } from "../../src/modules/processing/Files.ts"

it.effect("requires positive scanner clearance and never follows a redirect with file bytes", () =>
  Effect.gen(function*() {
    const check = (body: unknown) =>
      scan(Buffer.from("sample")).pipe(
        Effect.provideService(FetchHttpClient.Fetch, (url, init) => {
          assert.strictEqual(String(url), "https://worker.example/scan")
          assert.strictEqual(init?.redirect, "error")
          return Promise.resolve(Response.json(body))
        })
      )

    yield* check({ clean: true })
    assert.strictEqual((yield* Effect.flip(check({ clean: false }))).reason, "Infected")
    assert.strictEqual((yield* Effect.flip(check({ status: "ok" }))).reason, "Unavailable")
  }).pipe(Effect.provide([
    NodeServices.layer,
    ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_SCAN_PROVIDER: "managed",
      ENVOYOS_PROCESSING_URL: "https://worker.example",
      ENVOYOS_PROCESSING_TOKEN: randomUUID()
    }))
  ])))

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
  }).pipe(Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromUnknown({}))])))

it.effect("keeps signed object URLs off public CDN hosts", () =>
  Effect.gen(function*() {
    const url = "https://storage.example/photos/one.png"
    assert.strictEqual(yield* publicAsset(url), "https://cdn.example/photos/one.png")
    assert.strictEqual((yield* Effect.flip(publicAsset(url + "?signature=" + randomUUID()))).reason, "Denied")
  }).pipe(
    Effect.provide(
      ConfigProvider.layer(
        ConfigProvider.fromUnknown({ ENVOYOS_CDN_PROVIDER: "cloudflare", ENVOYOS_CDN_ORIGIN: "https://cdn.example" })
      )
    )
  ))

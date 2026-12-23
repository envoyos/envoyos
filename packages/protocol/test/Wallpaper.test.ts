import { assert, it } from "@effect/vitest"
import { unpackAsync, unpackWidgetAsync } from "@envoyos/protocol/AsyncArchive"
import { Manifest, type PackageError } from "@envoyos/protocol/Wallpaper"
import { encodePackage, pack, unpack } from "@envoyos/protocol/WallpaperArchive"
import { unpackWidget, widgetBytes } from "@envoyos/protocol/WidgetArchive"
import { Effect, Option, Result, Schema } from "effect"

const encode = (text: string) => new TextEncoder().encode(text)

const rejects = (result: Result.Result<unknown, PackageError>, reason: PackageError["reason"], detail?: string) => {
  const error = Result.isFailure(result) ? result.failure : undefined

  assert.strictEqual(error?.reason, reason)
  if (detail !== undefined) assert.strictEqual(error?.detail, detail)
}

it("turns an HTML directory into a portable wallpaper and keeps its assets", () => {
  const files = { "index.html": encode("<canvas></canvas>"), "images/sky.webp": new Uint8Array([1, 2]) }

  const installed = Result.getOrThrow(unpack(Result.getOrThrow(pack(files, "Evening")), "renamed"))

  assert.equal(installed.manifest.name, "Evening")
  assert.equal(installed.manifest.type, "web")
  assert.deepStrictEqual(installed.files["images/sky.webp"], files["images/sky.webp"])
})

it("validates package paths, budgets, control defaults and referenced files before installation", () => {
  const files = { "index.html": encode(""), "day.png": encode("") }
  const info = Result.getOrThrow(unpack(Result.getOrThrow(pack(files, "Sky")), "Sky")).manifest

  const track = { label: "Train", entry: "train.wav", at: 1, repeat: 32, loop: false, volume: .5 }
  const assets = { ...files, "train.wav": encode("sound") }
  const archive = Result.getOrThrow(encodePackage({ ...info, soundtrack: [track] }, assets))

  assert.deepStrictEqual(Result.getOrThrow(unpack(archive, "Sky")).manifest.soundtrack, [track])
  rejects(encodePackage({ ...info, soundtrack: [track] }, files), "MissingFile", "train.wav")

  const tracks = [
    [{ loop: true }, "LoopOrRepeat"],
    [{ at: -1 }, "Manifest"],
    [{ repeat: 0 }, "Manifest"],
    [{ volume: 2 }, "Manifest"],
    [{ entry: "day.png" }, "MissingFile"]
  ] as const
  for (const [patch, reason] of tracks) {
    rejects(encodePackage({ ...info, soundtrack: [{ ...track, ...patch }] }, assets), reason)
  }
  rejects(encodePackage({ ...info, soundtrack: Array.from({ length: 13 }, () => track) }, assets), "Manifest")

  rejects(pack({ ...files, "../secret": encode("") }, "Sky"), "Path")
  rejects(pack(Object.fromEntries(Array.from({ length: 257 }, (_, i) => [String(i), encode("")])), "Sky"), "Entries")
  rejects(
    encodePackage({ ...info, type: "scene", entry: "scene.json" }, { ...files, "scene.json": encode("{}") }),
    "Scene"
  )
  rejects(
    encodePackage({ ...info, type: "dynamic", entry: "day.png", dark: "night.png" }, files),
    "MissingFile",
    "night.png"
  )
  rejects(
    encodePackage(
      { ...info, settings: { rain: { type: "slider", label: "Rain", min: 0, max: 10, default: 20 } } },
      files
    ),
    "ControlRange",
    "rain"
  )
})

it("checks desktop widget packages before accepting scripts or custom settings", () => {
  const files = { "index.html": encode("<main></main>") }
  const archive = (properties: Record<string, unknown>) =>
    Result.getOrThrow(pack({
      ...files,
      "widget.json": encode(JSON.stringify({
        format: 1,
        name: "Daylight",
        author: "Studio",
        version: "1",
        ...properties
      }))
    }, "Daylight"))

  assert.equal(
    Result.getOrThrow(unpackWidget(Result.getOrThrow(pack(files, "Demo")), "Example")).manifest.name,
    "Example"
  )

  const widget = Result.getOrThrow(unpackWidget(
    archive({ trusted: true, settings: { city: { type: "text", label: "City", default: "Kyoto" } } }),
    "Demo"
  ))

  assert.equal(widget.manifest.name, "Daylight")
  assert.equal(widget.manifest.settings?.city?.default, "Kyoto")
  assert.notProperty(widget.manifest, "trusted")
  rejects(unpackWidget(archive({ entry: "remote.html" }), "Demo"), "MissingFile", "remote.html")
  rejects(
    unpackWidget(archive({ settings: { text: { type: "image", label: "Picture", default: "" } } }), "Demo"),
    "FileControl"
  )

  const extras = Object.fromEntries(Array.from({ length: 64 }, (_, i) => ["asset-" + i, encode("")]))
  rejects(unpackWidget(Result.getOrThrow(pack({ ...files, ...extras }, "Demo")), "Demo"), "Entries", "64")
  rejects(unpackWidget(new Uint8Array(widgetBytes + 1), "Demo"), "ArchiveSize", "4")
})

it.effect("reads archives asynchronously with the same files and limits as the synchronous reader", () =>
  Effect.gen(function*() {
    const files = { "index.html": encode("<canvas></canvas>"), "images/sky.webp": new Uint8Array([1, 2]) }
    const archive = Result.getOrThrow(pack(files, "Evening"))

    assert.deepStrictEqual(yield* unpackAsync(archive, "renamed"), Result.getOrThrow(unpack(archive, "renamed")))

    const extras = Object.fromEntries(Array.from({ length: 64 }, (_, i) => ["asset-" + i, encode("")]))
    const crowded = Result.getOrThrow(pack({ ...files, ...extras }, "Demo"))
    const error = yield* Effect.flip(unpackWidgetAsync(crowded, "Demo"))

    rejects(Result.fail(error), "Entries", "64")
    rejects(unpackWidget(crowded, "Demo"), "Entries", "64")
  }))

it("reads the package version from `format`, the field every EnvoyOS document uses", () => {
  const manifest = { name: "Evening", author: "Studio", version: "1", type: "web", entry: "index.html" }
  const decode = Schema.decodeUnknownOption(Manifest)

  assert.isTrue(Option.isSome(decode({ format: 1, id: "evening", ...manifest })))
  assert.isTrue(Option.isNone(decode({ schemaVersion: 1, id: "evening", ...manifest })))
})

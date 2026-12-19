import { assert, it } from "@effect/vitest"
import { encodePackage, pack, unpack } from "@envoyos/protocol/WallpaperArchive"
import { unpackWidget, widgetBytes } from "@envoyos/protocol/WidgetArchive"

const encode = (text: string) => new TextEncoder().encode(text)

it("turns an HTML directory into a portable wallpaper and keeps its assets", () => {
  const files = { "index.html": encode("<canvas></canvas>"), "images/sky.webp": new Uint8Array([1, 2]) }

  const installed = unpack(pack(files, "Evening"), "renamed")

  assert.equal(installed.manifest.name, "Evening")
  assert.equal(installed.manifest.type, "web")
  assert.deepStrictEqual(installed.files["images/sky.webp"], files["images/sky.webp"])
})

it("validates package paths, budgets, control defaults and referenced files before installation", () => {
  const files = { "index.html": encode(""), "day.png": encode("") }
  const info = unpack(pack(files, "Sky"), "Sky").manifest

  const track = { label: "Train", entry: "train.wav", at: 1, repeat: 32, loop: false, volume: .5 }
  const assets = { ...files, "train.wav": encode("sound") }
  const archive = encodePackage({ ...info, soundtrack: [track] }, assets)

  assert.deepStrictEqual(unpack(archive, "Sky").manifest.soundtrack, [track])
  assert.throws(() => encodePackage({ ...info, soundtrack: [track] }, files), /train.wav/)
  for (const patch of [{ loop: true }, { at: -1 }, { repeat: 0 }, { volume: 2 }, { entry: "day.png" }]) {
    assert.throws(() => encodePackage({ ...info, soundtrack: [{ ...track, ...patch }] }, assets))
  }
  assert.throws(() => encodePackage({ ...info, soundtrack: Array.from({ length: 13 }, () => track) }, assets))

  assert.throws(() => pack({ ...files, "../secret": encode("") }, "Sky"), /relative/)
  assert.throws(
    () => pack(Object.fromEntries(Array.from({ length: 257 }, (_, i) => [String(i), encode("")])), "Sky"),
    /256/
  )
  assert.throws(() =>
    encodePackage({ ...info, type: "scene", entry: "scene.json" }, { ...files, "scene.json": encode("{}") })
  )
  assert.throws(
    () => encodePackage({ ...info, type: "dynamic", entry: "day.png", dark: "night.png" }, files),
    /night.png/
  )
  assert.throws(
    () =>
      encodePackage(
        { ...info, settings: { rain: { type: "slider", label: "Rain", min: 0, max: 10, default: 20 } } },
        files
      ),
    /range/
  )
})

it("checks desktop widget packages before accepting scripts or custom settings", () => {
  const files = { "index.html": encode("<main></main>") }
  const archive = (properties: Record<string, unknown>) =>
    pack({
      ...files,
      "widget.json": encode(JSON.stringify({
        schemaVersion: 1,
        name: "Daylight",
        author: "Studio",
        version: "1",
        ...properties
      }))
    }, "Daylight")

  assert.equal(unpackWidget(pack(files, "Demo"), "Example").manifest.name, "Example")

  const widget = unpackWidget(
    archive({ trusted: true, settings: { city: { type: "text", label: "City", default: "Kyoto" } } }),
    "Demo"
  )

  assert.equal(widget.manifest.name, "Daylight")
  assert.equal(widget.manifest.settings?.city?.default, "Kyoto")
  assert.notProperty(widget.manifest, "trusted")
  assert.throws(() => unpackWidget(archive({ entry: "remote.html" }), "Demo"), /remote.html/)
  assert.throws(
    () => unpackWidget(archive({ settings: { text: { type: "image", label: "Picture", default: "" } } }), "Demo"),
    /bundled/
  )
  const extras = Object.fromEntries(Array.from({ length: 64 }, (_, i) => ["asset-" + i, encode("")]))
  assert.throws(() => unpackWidget(pack({ ...files, ...extras }, "Demo"), "Demo"), /64 entries/)
  assert.throws(() => unpackWidget(new Uint8Array(widgetBytes + 1), "Demo"), /4 MiB/)
})

import { assert, it } from "@effect/vitest"
import { encodePackage, pack, unpack } from "@envoyos/protocol/WallpaperArchive"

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

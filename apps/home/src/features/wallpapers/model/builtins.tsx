/**
 * Serialize Home’s scenes with their timelines, poster and local assets for offline playback.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Wallpaper } from "../../home/model/gallery.ts"
import { soundtrack } from "../../home/model/soundtrack.ts"
import { illustration } from "../../home/paint/illustration.ts"
import type { Artwork } from "./storage.ts"

// Ship the same browser modules that the worker runs, without a second renderer.
const sources = import.meta.glob<string>("../../../wallpapers/*.mjs", { eager: true, query: "?raw", import: "default" })

function canvasPage(scene: Wallpaper, { renderer, modules, images }: NonNullable<ReturnType<typeof illustration>>) {
  const anchor = scene.id === "horizon" ? "35.65%" : "50%"

  const setup = scene.id === "horizon" || scene.id === "orbit" ?
    `
let draw
function poster() {
  draw = null
  if (!canvas.isConnected) return

  const image = new Image()
  image.src = wallpaper.asset("preview.webp")
  image.className = "still"
  canvas.replaceWith(image)
}

try {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "low-power" })
  const device = await adapter?.requestDevice({ requiredLimits: { maxTextureDimension2D: adapter.limits.maxTextureDimension2D } })

  if (device) {
    device.lost.then(poster)
    device.addEventListener("uncapturederror", poster)
    const resize = () => {
      canvas.width = Math.min(15360, device.limits.maxTextureDimension2D, Math.round(canvas.clientWidth * devicePixelRatio))
      canvas.height = Math.round(canvas.width * 9 / 16)
    }
    resize()
    const images = await decode(${JSON.stringify(images)})
    const bitmaps = await Promise.all(images.map(image => createImageBitmap(image)))
    draw = ${renderer}(canvas, device, bitmaps)
    for (const bitmap of bitmaps) bitmap.close()
    window.addEventListener("resize", () => {
      if (!draw) return
      resize()
      update()
    })
  } else poster()
} catch {
  poster()
}
` :
    `
const images = await decode(${JSON.stringify(images)})
const context = canvas.getContext("2d", { alpha: false })
context.scale(1.2,1.2)
const paint = ${renderer}(images)
const draw = (t, disabled) => paint(context, t, disabled)
`

  return `<!doctype html>
<style>canvas,.still{position:absolute;top:${anchor};left:${scene.focus}%;translate:-${scene.focus}% -${anchor};width:max(100vw,177.778vh);aspect-ratio:16/9}</style>
<canvas width="1920" height="1080"></canvas>
<script type="module">
import { wallpaper } from "@envoyos/wallpaper"
import { ${renderer} } from "./${modules[0]}"
const canvas = document.querySelector("canvas")
async function decode(paths) {
  return Promise.all(paths.map(async path => {
    const img = new Image()
    img.src = wallpaper.asset(path)
    await img.decode()
    return img
  }))
}
${setup}
let disabled
let elapsed = 0

function update() {
  disabled = new Set(Object.keys(wallpaper.settings).filter(key => !wallpaper.settings[key]))
  draw?.(elapsed,disabled,wallpaper.fps)
}

function animate(time) {
  if (!draw) return
  elapsed = time / 1000
  if (disabled.size < ${scene.layers.length}) draw(elapsed,disabled,wallpaper.fps)
  requestAnimationFrame(animate)
}

if (draw) {
  update()
  wallpaper.onSettingsChange(update)
  requestAnimationFrame(animate)
}
</script>`
}

const asset = Effect.fnUntraced(function*(url: string) {
  const response = yield* Effect.tryPromise(() => fetch(url))

  if (!response.ok) return yield* Effect.fail("Couldn’t load the artwork.")

  return yield* Effect.tryPromise(() => response.blob())
})

/** @internal */
export const portable = Effect.fnUntraced(function*(scene: Wallpaper, enabled: ReadonlyArray<string>) {
  const id = "wall-" + crypto.randomUUID()

  if (!scene.id || scene.id === "still") {
    const poster = yield* asset(scene.thumbnail)
    const entry = scene.id === "still" ? "wallpaper.webp" : "photo.jpg"

    return {
      id,
      manifest: {
        id,
        name: scene.name,
        schemaVersion: 1,
        author: scene.id === "still" ? "EnvoyOS" : "You",
        version: "1.0.0",
        type: "image",
        entry
      },
      files: new Map([[entry, poster]])
    } satisfies Artwork
  }

  if (!scene.files) return yield* Effect.fail("Download this wallpaper first.")

  const inputs = illustration(scene.id, scene.files)
  if (!inputs) return yield* Effect.fail("Unknown wallpaper.")

  const settings = Object.fromEntries(
    scene.layers.map((label) => [label, { type: "toggle" as const, label, default: enabled.includes(label) }])
  )
  const tracks = soundtrack(scene.id)
  const manifest = {
    schemaVersion: 1,
    id: "envoyos." + scene.id,
    name: scene.name,
    version: scene.version ?? "1.0.0",
    author: "EnvoyOS",
    entry: "index.html",
    type: "web",
    preview: "preview.webp",
    poster: "preview.webp",
    ...(tracks.length ? { soundtrack: tracks } : {}),
    settings
  } as const

  const files = new Map([["index.html", new Blob([canvasPage(scene, inputs)], { type: "text/html" })]])

  for (const path of ["preview.webp", ...inputs.images, ...tracks.map((track) => track.entry)]) {
    const file = scene.files.get(path)
    if (!file) return yield* Effect.fail("A file is missing. Download this wallpaper again.")

    files.set(path, file)
  }

  for (const name of inputs.modules) {
    const script = sources["../../../wallpapers/" + name]!.replace("from \"three\"", "from \"./three.core.js\"")
    files.set(name, new Blob([script], { type: "text/javascript" }))
  }

  if (scene.id === "orbit") {
    const credit =
      "NASA Earth Observatory, Black Marble 2016. Marine clouds from NASA Worldview / GIBS, Terra MODIS, 2024-06-03."
    files.set("credits.txt", new Blob([credit], { type: "text/plain" }))
  }

  if (scene.id === "horizon") {
    // Keep the library out of the Home bundle and the portable player independent of a CDN.
    const [core, license] = yield* Effect.all([
      Effect.tryPromise(() => import("../../../../node_modules/three/build/three.core.js?raw")),
      Effect.tryPromise(() => import("../../../../node_modules/three/LICENSE?raw"))
    ], { concurrency: 2 })

    files.set("three.core.js", new Blob([core.default], { type: "text/javascript" }))
    files.set("three-license.txt", new Blob([license.default], { type: "text/plain" }))
  }

  return { id, manifest, files, trusted: true } satisfies Artwork
})

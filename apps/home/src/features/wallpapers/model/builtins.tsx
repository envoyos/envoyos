/**
 * Serialize Home’s scenes with their timelines, poster and local assets for offline playback.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import detailedCities from "../../../wallpapers/black-marble-hd.webp"
import cities from "../../../wallpapers/black-marble.webp"
import carriage from "../../../wallpapers/carriage.png"
import reference from "../../../wallpapers/gargantua.png"
import coast from "../../../wallpapers/kamakura.png"
import valley from "../../../wallpapers/lauterbrunnen.png"
import pasture from "../../../wallpapers/pasture.png"
import signal from "../../../wallpapers/signal.png"
import traffic from "../../../wallpapers/traffic.png"
import detailedClouds from "../../../wallpapers/weather-hd.webp"
import clouds from "../../../wallpapers/weather.webp"
import type { Wallpaper } from "../../home/model/gallery.ts"
import { soundtrack } from "../../home/model/soundtrack.ts"
import type { Artwork } from "./storage.ts"

// Ship the same browser modules that the worker runs, without a second renderer.
const sources = import.meta.glob<string>("../../../wallpapers/*.mjs", { eager: true, query: "?raw", import: "default" })

interface CanvasScene {
  renderer: string
  modules: ReadonlyArray<string>
  images: Record<string, string>
}

const illustrations: Record<string, CanvasScene> = {
  alpine: {
    renderer: "prepareValley",
    modules: ["valley.mjs", "alpine-water.mjs"],
    images: { "lauterbrunnen.png": valley, "pasture.png": pasture }
  },
  garden: {
    renderer: "prepareCrossing",
    modules: ["crossing.mjs", "coast.mjs"],
    images: { "kamakura.png": coast, "carriage.png": carriage, "signal.png": signal, "traffic.png": traffic }
  },
  orbit: {
    renderer: "prepareDawn",
    modules: ["orbital-dawn.mjs", "atmosphere.mjs", "webgpu.mjs"],
    images: {
      "black-marble.webp": cities,
      "weather.webp": clouds,
      "black-marble-hd.webp": detailedCities,
      "weather-hd.webp": detailedClouds
    }
  },
  horizon: {
    renderer: "prepareGargantua",
    modules: ["gargantua.mjs", "accretion.mjs", "webgpu.mjs"],
    images: { "gargantua.png": reference }
  }
}

function canvasPage(scene: Wallpaper, { renderer, modules, images }: CanvasScene) {
  const paths = Object.keys(images)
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
    const images = await decode(${
      scene.id === "orbit" ? "dawnMaps(canvas.width, device.limits.maxTextureDimension2D)" : JSON.stringify(paths)
    })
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
const images = await decode(${JSON.stringify(paths)})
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
import { ${renderer}${scene.id === "orbit" ? ", dawnMaps" : ""} } from "./${modules[0]}"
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
  const poster = yield* asset(scene.thumbnail)

  if (!scene.id) {
    return {
      id,
      manifest: {
        id,
        name: scene.name,
        schemaVersion: 1,
        author: "You",
        version: "1.0.0",
        type: "image",
        entry: "photo.jpg"
      },
      files: new Map([["photo.jpg", poster]])
    } satisfies Artwork
  }

  const settings = Object.fromEntries(
    scene.layers.map((label) => [label, { type: "toggle" as const, label, default: enabled.includes(label) }])
  )
  const tracks = soundtrack(scene.id)
  const manifest = {
    schemaVersion: 1,
    id: "envoyos." + scene.id,
    name: scene.name,
    version: "1.0.0",
    author: "EnvoyOS",
    entry: "index.html",
    type: "web",
    preview: "preview.webp",
    poster: "preview.webp",
    ...(tracks.length ? { soundtrack: tracks.map((track, i) => ({ ...track, entry: "sound-" + i + ".mp3" })) } : {}),
    settings
  } as const
  const illustration = illustrations[scene.id]
  if (!illustration) return yield* Effect.fail("Unknown wallpaper.")

  const files = new Map([
    ["preview.webp", poster],
    ["index.html", new Blob([canvasPage(scene, illustration)], { type: "text/html" })]
  ])

  for (const name of illustration.modules) {
    const script = sources["../../../wallpapers/" + name]!.replace("from \"three\"", "from \"./three.core.js\"")
    files.set(name, new Blob([script], { type: "text/javascript" }))
  }

  for (const [name, url] of Object.entries(illustration.images)) files.set(name, yield* asset(url))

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

  for (const [index, track] of tracks.entries()) files.set("sound-" + index + ".mp3", yield* asset(track.entry))

  return { id, manifest, files, trusted: true } satisfies Artwork
})

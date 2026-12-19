/**
 * Serialize Home’s scenes with their timelines, poster and local assets for offline playback.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

import carriage from "../../../wallpapers/carriage.png"
import reference from "../../../wallpapers/horizon.png"
import coast from "../../../wallpapers/kamakura.png"
import valley from "../../../wallpapers/lauterbrunnen.png"
import pasture from "../../../wallpapers/pasture.png"
import signal from "../../../wallpapers/signal.png"
import traffic from "../../../wallpapers/traffic.png"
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
  horizon: { renderer: "prepareHorizon", modules: ["horizon.mjs"], images: { "horizon.png": reference } }
}

function canvasPage(scene: Wallpaper, { renderer, modules, images }: CanvasScene) {
  const paths = Object.keys(images)
  const anchor = scene.id === "horizon" ? "35.65%" : "50%"

  return `<!doctype html>
<style>canvas{position:absolute;top:${anchor};left:${scene.focus}%;translate:-${scene.focus}% -${anchor};width:max(100vw,177.778vh);aspect-ratio:16/9}</style>
<canvas width="1920" height="1080"></canvas>
<script type="module">
import { wallpaper } from "@envoyos/wallpaper"
import { ${renderer} } from "./${modules[0]}"
const context = document.querySelector("canvas").getContext("2d", { alpha: false })
context.scale(1.2,1.2)
const images = ${JSON.stringify(paths)}.map(path => {
  const img = new Image()
  img.src = wallpaper.asset(path)
  return img
})
await Promise.all(images.map(image => image.decode()))
const paint = ${renderer}(images)
let disabled
let elapsed = 0

function update() {
  disabled = new Set(Object.keys(wallpaper.settings).filter(key => !wallpaper.settings[key]))
  paint(context,elapsed,disabled)
}

function animate(time) {
  elapsed = time / 1000
  if (disabled.size < ${scene.layers.length}) paint(context,elapsed,disabled)
  requestAnimationFrame(animate)
}

update()
wallpaper.onSettingsChange(update)
requestAnimationFrame(animate)
</script>`
}

const controls = `<script type="module">
import { wallpaper } from "@envoyos/wallpaper"
const svg = document.querySelector("svg")
const timelines = [...svg.querySelectorAll("[data-motion]")].map(node => {
  const marker = document.createComment(node.dataset.motion)
  node.before(marker)
  return { marker, node }
})
function update() {
  for (const { node, marker } of timelines) {
    if (!wallpaper.settings[node.dataset.motion]) node.remove()
    else if (!node.isConnected) marker.after(node)
  }
  svg.pauseAnimations()
}
update()
wallpaper.onSettingsChange(update)
</script>`

function render(scene: Wallpaper) {
  const container = document.createElement("div")
  const root = createRoot(container)
  const Art = scene.art!

  try {
    flushSync(() =>
      root.render(
        <svg viewBox="0 0 1600 900" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <Art />
        </svg>
      )
    )

    return "<!doctype html><meta charset=utf-8><style>svg{display:block}</style>" + container.innerHTML + controls
  } finally {
    root.unmount()
  }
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
  const files = new Map([
    ["preview.webp", poster],
    ["index.html", new Blob([illustration ? canvasPage(scene, illustration) : render(scene)], { type: "text/html" })]
  ])

  if (illustration) {
    for (const name of illustration.modules) {
      const script = sources["../../../wallpapers/" + name]!
      files.set(name, new Blob([script], { type: "text/javascript" }))
    }

    for (const [name, url] of Object.entries(illustration.images)) files.set(name, yield* asset(url))
  }

  for (const [index, track] of tracks.entries()) files.set("sound-" + index + ".mp3", yield* asset(track.entry))

  return { id, manifest, files, trusted: true } satisfies Artwork
})

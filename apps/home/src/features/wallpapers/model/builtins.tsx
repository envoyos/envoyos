/**
 * Serialize Home’s scenes with their timelines, poster and local assets for offline playback.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

import alpine from "../../../wallpapers/alpine-full.webp"
import carriage from "../../../wallpapers/carriage.png"
import reference from "../../../wallpapers/horizon.png"
import coast from "../../../wallpapers/kamakura.png"
import signal from "../../../wallpapers/signal.png"
import traffic from "../../../wallpapers/traffic.png"
import type { Wallpaper } from "../../home/model/gallery.ts"
import { soundtrack } from "../../home/model/soundtrack.ts"
import type { Artwork } from "./storage.ts"

// Ship the same browser modules that the worker runs, without a second renderer.
const sources = import.meta.glob<string>("../../../wallpapers/*.mjs", { eager: true, query: "?raw", import: "default" })

function canvasPage(scene: Wallpaper) {
  const kamakura = scene.id === "garden"
  const paths = kamakura ? ["kamakura.png", "carriage.png", "signal.png", "traffic.png"] : ["horizon.png"]
  const anchor = kamakura ? "50%" : "35.65%"

  return `<!doctype html>
<style>canvas{position:absolute;top:${anchor};left:${scene.focus}%;translate:-${scene.focus}% -${anchor};width:max(100vw,177.778vh);aspect-ratio:16/9}</style>
<canvas width="1920" height="1080"></canvas>
<script type="module">
import { wallpaper } from "@envoyos/wallpaper"
import { ${kamakura ? "prepareCrossing" : "prepareHorizon"} } from "./${kamakura ? "crossing" : "horizon"}.mjs"
const context = document.querySelector("canvas").getContext("2d", { alpha: false })
context.scale(1.2,1.2)
const images = ${JSON.stringify(paths)}.map(path => {
  const img = new Image()
  img.src = wallpaper.asset(path)
  return img
})
await Promise.all(images.map(image => image.decode()))
const paint = ${kamakura ? "prepareCrossing" : "prepareHorizon"}(images)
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

    for (const image of container.querySelectorAll("image")) image.setAttribute("href", "landscape.webp")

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
  const files = new Map([
    ["preview.webp", poster],
    ["index.html", new Blob([scene.art ? render(scene) : canvasPage(scene)], { type: "text/html" })]
  ])

  const modules = scene.id === "garden"
    ? ["crossing.mjs", "coast.mjs"]
    : scene.id === "horizon"
    ? ["horizon.mjs"]
    : []
  for (const name of modules) {
    const script = sources["../../../wallpapers/" + name]!
    files.set(name, new Blob([script], { type: "text/javascript" }))
  }

  if (scene.id === "alpine") files.set("landscape.webp", yield* asset(alpine))

  if (scene.id === "horizon") files.set("horizon.png", yield* asset(reference))
  if (scene.id === "garden") {
    files.set("kamakura.png", yield* asset(coast))
    files.set("carriage.png", yield* asset(carriage))
    files.set("signal.png", yield* asset(signal))
    files.set("traffic.png", yield* asset(traffic))
    for (const [index, track] of tracks.entries()) files.set("sound-" + index + ".mp3", yield* asset(track.entry))
  }

  return { id, manifest, files, trusted: true } satisfies Artwork
})

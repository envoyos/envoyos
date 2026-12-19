/**
 * Serialize Home’s vector scenes with their timelines, poster and local assets for offline playback.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

import alpine from "../../../wallpapers/alpine-full.webp"
import type { Wallpaper } from "../../home/model/gallery.ts"
import type { Artwork } from "./storage.ts"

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

  if (!scene.art) {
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
    settings
  } as const
  const files = new Map([["preview.webp", poster], ["index.html", new Blob([render(scene)], { type: "text/html" })]])

  if (scene.id === "alpine") files.set("landscape.webp", yield* asset(alpine))

  return { id, manifest, files, trusted: true } satisfies Artwork
})

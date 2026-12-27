/**
 * Serialize Home’s scenes with their timelines, poster and local assets for offline playback.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { gallery, type Wallpaper } from "../../home/model/gallery.ts"
import { soundtrack } from "../../home/model/soundtrack.ts"
import { illustration } from "../../home/paint/illustration.ts"
import { canvasScene } from "../inline/canvasScene.ts"
import type { Artwork } from "./storage.ts"

// Ship the same browser modules that the worker runs, without a second renderer.
const sources = import.meta.glob<string>("../../../wallpapers/*.mjs", { eager: true, query: "?raw", import: "default" })

function canvasPage(scene: Wallpaper, { renderer, modules, images }: NonNullable<ReturnType<typeof illustration>>) {
  const anchor = scene.id === "horizon" ? "35.65%" : "50%"
  const options = JSON.stringify({
    gpu: scene.id === "horizon" || scene.id === "orbit",
    renderer,
    images,
    layers: scene.layers.length
  }).replaceAll("<", "\\u003c")

  // The player is a self-contained function, so its source text runs on its own in the exported page. The imports
  // stay in the page, where the wallpaper loader rewrites the relative one.
  return `<!doctype html>
<style>canvas,.still{position:absolute;top:${anchor};left:${scene.focus}%;translate:-${scene.focus}% -${anchor};width:max(100vw,177.778vh);aspect-ratio:16/9}</style>
<canvas width="1920" height="1080"></canvas>
<script type="module">
import { wallpaper } from "@envoyos/wallpaper"
import * as renderers from "./${modules[0]}"
await (${String(canvasScene)})(wallpaper, renderers, ${options})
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

  if (!scene.layers.length) {
    const bundled = gallery.some((entry) => entry.id === scene.id)
    const poster = yield* asset(scene.thumbnail)
    const entry = bundled ? "wallpaper.webp" : "photo.jpg"

    return {
      id,
      manifest: {
        id,
        name: scene.name,
        format: 1,
        author: bundled ? "EnvoyOS" : "You",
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
    format: 1,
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

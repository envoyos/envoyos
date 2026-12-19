/**
 * Keep the animation clock and draw calls off the Home event loop.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import detailedCities from "../../../wallpapers/black-marble-hd.webp"
import cities from "../../../wallpapers/black-marble.webp"
import carriage from "../../../wallpapers/carriage.png"
// oxlint-disable-next-line effect/no-js-extension-imports -- Portable packages run this ES module directly in browsers.
import { prepareCrossing, quietCrossing } from "../../../wallpapers/crossing.mjs"
import reference from "../../../wallpapers/gargantua.png"
import coast from "../../../wallpapers/kamakura.png"
import valley from "../../../wallpapers/lauterbrunnen.png"
import pasture from "../../../wallpapers/pasture.png"
import signal from "../../../wallpapers/signal.png"
import traffic from "../../../wallpapers/traffic.png"
// oxlint-disable-next-line effect/no-js-extension-imports -- Portable packages run this ES module directly in browsers.
import { prepareValley } from "../../../wallpapers/valley.mjs"
import detailedClouds from "../../../wallpapers/weather-hd.webp"
import clouds from "../../../wallpapers/weather.webp"

/** @internal */
export interface PlaybackOptions {
  speed: number
  fps: number
  muted: string
  paused: boolean
}

type Paint = (seconds: number) => void

interface Illustration {
  assets: ReadonlyArray<string>
  prepare: (
    images: ReadonlyArray<ImageBitmap>
  ) => (context: OffscreenCanvasRenderingContext2D, seconds: number, disabled: ReadonlySet<string>) => void
}

const illustrations: Record<string, Illustration> = {
  alpine: { assets: [valley, pasture], prepare: prepareValley },
  garden: { assets: [coast, carriage, signal, traffic], prepare: prepareCrossing }
}

const decode = Effect.fnUntraced(function*(url: string) {
  const response = yield* Effect.tryPromise((signal) => fetch(url, { signal }))

  if (!response.ok) return yield* Effect.fail("Missing artwork")

  const blob = yield* Effect.tryPromise(() => response.blob())

  return yield* Effect.tryPromise(() => createImageBitmap(blob))
})

let canvas: OffscreenCanvas
let options: PlaybackOptions
let disabled = new Set<string>()
let draw: Paint | undefined
let pending = 0
let scene = ""
let elapsed = 0
let last = 0
let next = 0

const initialize = Effect.fnUntraced(function*(id: string) {
  if (id === "horizon" || id === "orbit") {
    if (!navigator.gpu) return yield* Effect.fail("WebGPU unavailable")

    const adapter = yield* Effect.tryPromise(() => navigator.gpu.requestAdapter({ powerPreference: "low-power" }))

    if (!adapter) return yield* Effect.fail("WebGPU unavailable")

    const device = yield* Effect.tryPromise(() =>
      adapter.requestDevice({ requiredLimits: { maxTextureDimension2D: adapter.limits.maxTextureDimension2D } })
    )
    const unavailable = () => self.postMessage("unavailable")

    device.addEventListener("uncapturederror", unavailable)
    yield* Effect.forkDetach(Effect.promise(() => device.lost).pipe(Effect.tap(() => Effect.sync(unavailable))))

    if (id === "orbit") {
      const { dawnMaps, prepareDawn } = yield* Effect.tryPromise(() =>
        // oxlint-disable-next-line effect/no-js-extension-imports -- Portable packages run this ES module directly in browsers.
        import("../../../wallpapers/orbital-dawn.mjs")
      )
      const maps: Record<string, string> = {
        "black-marble.webp": cities,
        "weather.webp": clouds,
        "black-marble-hd.webp": detailedCities,
        "weather-hd.webp": detailedClouds
      }
      const paths = dawnMaps(canvas.width, device.limits.maxTextureDimension2D)
      const images = yield* Effect.forEach(paths, (path) => decode(maps[path]!), { concurrency: 2 })
      const render = prepareDawn(canvas, device, images)

      for (const image of images) image.close()

      return (seconds: number) => render(seconds, disabled, options.fps)
    }

    const { prepareGargantua } = yield* Effect.tryPromise(() =>
      // oxlint-disable-next-line effect/no-js-extension-imports -- Portable packages run this ES module directly in browsers.
      import("../../../wallpapers/gargantua.mjs")
    )
    const image = yield* decode(reference)
    const render = prepareGargantua(canvas, device, [image])
    image.close()

    return (seconds: number) => render(seconds, disabled, options.fps)
  }

  const artwork = illustrations[id]
  const context = canvas.getContext("2d", { alpha: false })

  if (!context || !artwork) return yield* Effect.fail("Canvas unavailable")

  const images = yield* Effect.forEach(artwork.assets, decode, { concurrency: 4 })
  const paint = artwork.prepare(images)

  return (seconds: number) => {
    context.save()
    context.scale(canvas.width / 1600, canvas.height / 900)
    paint(context, seconds, disabled)
    context.restore()
  }
})

function tick(now: number) {
  if (now + 1 >= next) {
    const quiet = scene === "garden" && quietCrossing(elapsed, disabled)
    const interval = quiet ? 125 : 1000 / options.fps
    elapsed += (now - last) * options.speed / 100000
    last = now
    next = now > next + interval ? now + interval : next + interval
    draw?.(elapsed)
  }

  pending = requestAnimationFrame(tick)
}

function resume() {
  if (pending) cancelAnimationFrame(pending)
  pending = 0
  if (!draw || options.paused) return

  self.postMessage(elapsed)
  last = performance.now()
  next = last + 1000 / options.fps
  pending = requestAnimationFrame(tick)
}

self.onmessage = (
  { data }: MessageEvent<
    { canvas?: OffscreenCanvas; id: string; width: number; height: number; options: PlaybackOptions }
  >
) => {
  if (data.canvas) {
    canvas = data.canvas
    scene = data.id
  }
  const resized = canvas.width !== data.width || canvas.height !== data.height
  const changed = !options || options.muted !== data.options.muted

  if (resized) {
    canvas.width = data.width
    canvas.height = data.height
  }
  options = data.options

  if (changed) {
    disabled = new Set(options.muted.split(","))
  }

  if (data.canvas) {
    Effect.runFork(
      initialize(data.id).pipe(
        Effect.matchCause({
          onFailure: () => self.postMessage("unavailable"),
          onSuccess: (paint) => {
            draw = paint
            paint(elapsed)
            self.postMessage("ready")
            resume()
          }
        })
      )
    )
    return
  }

  if (resized || changed) draw?.(elapsed)
  resume()
}

/**
 * Keep the animation clock and draw calls off the Home event loop.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

// oxlint-disable-next-line effect/no-js-extension-imports -- Portable packages run this ES module directly in browsers.
import { prepareCrossing, quietCrossing } from "../../../wallpapers/crossing.mjs"

/** @internal */
export interface PlaybackOptions {
  speed: number
  fps: number
  muted: string
  paused: boolean
}

type Paint = (seconds: number) => void

const decode = (file: Blob) => Effect.tryPromise(() => createImageBitmap(file))

let canvas: OffscreenCanvas
let options: PlaybackOptions
let disabled = new Set<string>()
let draw: Paint | undefined
let pending = 0
let scene = ""
let elapsed = 0
let last = 0
let next = 0

const initialize = Effect.fnUntraced(function*(id: string, images: ReadonlyArray<Blob>) {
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

    const prepare = yield* Effect.tryPromise(() =>
      id === "orbit"
        // oxlint-disable-next-line effect/no-js-extension-imports -- Portable packages run this ES module directly in browsers.
        ? import("../../../wallpapers/orbital-dawn.mjs").then((module) => module.prepareDawn)
        // oxlint-disable-next-line effect/no-js-extension-imports -- Portable packages run this ES module directly in browsers.
        : import("../../../wallpapers/gargantua.mjs").then((module) => module.prepareGargantua)
    )
    const bitmaps = yield* Effect.forEach(images, decode, { concurrency: 2 })
    const render = prepare(canvas, device, bitmaps)

    for (const image of bitmaps) image.close()

    return (seconds: number) => render(seconds, disabled, options.fps)
  }

  const context = canvas.getContext("2d", { alpha: false })

  if (!context || id !== "garden") return yield* Effect.fail("Canvas unavailable")

  const bitmaps = yield* Effect.forEach(images, decode, { concurrency: 4 })
  const paint = prepareCrossing(bitmaps)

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
    {
      canvas?: OffscreenCanvas
      images?: ReadonlyArray<Blob>
      id: string
      width: number
      height: number
      options: PlaybackOptions
    }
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

  if (data.canvas && data.images) {
    Effect.runFork(
      initialize(data.id, data.images).pipe(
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

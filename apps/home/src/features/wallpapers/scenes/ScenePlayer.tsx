/**
 * The desktop and editor share the same clock, image decoder and drawing surface.
 * @stability unstable
 * @since 0.0.1
 */
import type { Scene } from "@envoyos/protocol/WallpaperScene"
import { useMediaQuery } from "@envoyos/ui/media-query"
import * as Effect from "effect/Effect"
import { useEffect, useEffectEvent, useRef, useState } from "react"

import { paintHills, paintScene } from "./Layers.ts"

interface Props {
  scene: Scene
  files: ReadonlyMap<string, Blob>
  paused: boolean
  fps: number
  dark: boolean
  speed: number
  fit?: string
  onError?: () => void
  onReady?: (canvas: HTMLCanvasElement) => void
}

function darkness(lighting: Scene["lighting"], elapsed: number, dark: boolean) {
  switch (lighting) {
    case "theme":
      return dark ? 1 : 0
    case "day":
      return 0
    case "night":
      return 1
    case "cycle":
      return (1 - Math.cos(elapsed * Math.PI / 45)) / 2
    case "clock": {
      const now = new Date()
      const hour = now.getHours() + now.getMinutes() / 60

      return Math.min(1, Math.max(0, Math.abs(hour - 12) - 5))
    }
  }
}

// Decode sequentially so a collection of large photos never needs full resolution in memory together.
function decodeArtwork(blob: Blob) {
  return Effect.tryPromise(() => createImageBitmap(blob).then((bitmap) => {
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height))

    if (scale === 1) return bitmap

    const scaled = document.createElement("canvas")
    const context = scaled.getContext("2d")

    // Without a 2D context the full-size bitmap still draws, at the memory cost scaling avoids.
    if (!context) return bitmap

    try {
      scaled.width = Math.max(1, Math.round(bitmap.width * scale))
      scaled.height = Math.max(1, Math.round(bitmap.height * scale))
      context.drawImage(bitmap, 0, 0, scaled.width, scaled.height)

      return scaled
    } finally {
      bitmap.close()
    }
  }))
}

type Artwork = HTMLCanvasElement | ImageBitmap

function close(artwork: Artwork) {
  if (artwork instanceof ImageBitmap) artwork.close()
}

// Close each artwork of `from` that `keep` does not hold.
function closeUnused(
  from: ReadonlyMap<string, { readonly artwork: Artwork }>,
  keep: ReadonlyMap<string, { readonly artwork: Artwork }>
) {
  const kept = new Set([...keep.values()].map(({ artwork }) => artwork))
  for (const { artwork } of from.values()) {
    if (!kept.has(artwork)) close(artwork)
  }
}

/** @internal */
export function ScenePlayer({ scene, files, paused, fps, dark, speed, fit, onReady, onError }: Props) {
  const fail = useEffectEvent(() => onError?.())
  const ready = useEffectEvent((element: HTMLCanvasElement) => onReady?.(element))
  const canvas = useRef<HTMLCanvasElement>(null)
  const elapsed = useRef(0)
  const hills = useRef(new Map<string, HTMLCanvasElement>())
  const pointer = useRef({ x: 0, y: 0 })
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)")
  const [images, setImages] = useState<ReadonlyMap<string, Artwork>>(new Map())
  const paths = [...new Set(scene.layers.flatMap((layer) => layer.kind === "image" ? [layer.source] : []))].sort().join(
    "\n"
  )

  // Decoded artwork by path, with the blob it came from. A reload reuses what is still shown and closes a bitmap
  // only after the images that replace it are set, so a frame never draws a closed bitmap.
  const decoded = useRef(new Map<string, { readonly blob: Blob; readonly artwork: Artwork }>())

  useEffect(() => {
    if (!paths) return

    let cancelled = false
    const previous = decoded.current
    const loaded = new Map<string, { readonly blob: Blob; readonly artwork: Artwork }>()

    Effect.runFork(
      Effect.forEach(paths.split("\n"), (path) => Effect.gen(function*() {
        if (cancelled) return

        const blob = files.get(path)

        if (!blob) return yield* Effect.fail("Missing scene image." as const)

        const kept = previous.get(path)
        const artwork = kept?.blob === blob ? kept.artwork : yield* decodeArtwork(blob)

        if (!cancelled) loaded.set(path, { blob, artwork })
        else if (artwork !== kept?.artwork) close(artwork)
      })).pipe(Effect.match({
        onFailure: () => {
          if (cancelled) return

          closeUnused(loaded, previous)
          fail()
        },
        onSuccess: () => {
          if (cancelled) return

          setImages(new Map([...loaded].map(([path, entry]) => [path, entry.artwork])))
          closeUnused(previous, loaded)
          decoded.current = loaded
        }
      }))
    )

    return () => {
      cancelled = true
      if (decoded.current !== loaded) closeUnused(loaded, previous)
    }
  }, [files, paths])

  useEffect(() => () => {
    setImages(new Map())
    for (const { artwork } of decoded.current.values()) close(artwork)
    decoded.current = new Map()
  }, [])

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext("2d", { alpha: false })

    if (!context || !element) {
      fail()
      return
    }

    const artwork = new Map(images)
    const colors = new Set(scene.layers.flatMap((layer) => layer.kind === "hills" ? [layer.color] : []))

    for (const color of hills.current.keys()) {
      if (!colors.has(color)) hills.current.delete(color)
    }
    for (const color of colors) {
      const hill = hills.current.get(color) ?? paintHills(color)
      hills.current.set(color, hill)
      artwork.set(color, hill)
    }

    if (scene.layers.some((layer) => layer.kind === "image" && !images.has(layer.source))) return

    const moving = scene.lighting === "cycle" ||
      scene.layers.some((layer) => layer.visible && layer.opacity && layer.speed && layer.kind !== "hills")
    const parallax = scene.layers.some((layer) => layer.visible && layer.depth && layer.kind !== "water")
    const target = { ...pointer.current }
    const interval = 1000 / Math.max(1, Math.min(60, fps))
    let painted = false
    let frame = 0
    let last = 0
    let timeout = 0

    function draw(now: number) {
      frame = 0
      const run = !paused && !reduced && !document.hidden

      if (run && last && now - last < interval - 1) {
        frame = requestAnimationFrame(draw)
        return
      }

      if (run && last) elapsed.current += Math.min(1, (now - last) / 1000) * speed

      last = now
      pointer.current.x += (target.x - pointer.current.x) * 0.18
      pointer.current.y += (target.y - pointer.current.y) * 0.18

      try {
        paintScene(
          context!,
          scene,
          artwork,
          elapsed.current,
          darkness(scene.lighting, elapsed.current, dark),
          pointer.current
        )
      } catch {
        fail()
        return
      }

      if (!painted) {
        ready(element!)
        painted = true
      }

      const settling = Math.abs(target.x - pointer.current.x) + Math.abs(target.y - pointer.current.y) > 0.002

      if (run && (moving || settling)) frame = requestAnimationFrame(draw)
      else if (scene.lighting === "clock" && !document.hidden && !paused) timeout = window.setTimeout(start, 60000)
    }

    function stop() {
      cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
      last = 0
    }

    function start() {
      stop()
      draw(performance.now())
    }

    function move(event: PointerEvent) {
      if (paused || reduced || document.hidden) return

      target.x = event.clientX / window.innerWidth * 2 - 1
      target.y = event.clientY / window.innerHeight * 2 - 1

      if (!frame) {
        window.clearTimeout(timeout)
        frame = requestAnimationFrame(draw)
      }
    }

    start()

    if (parallax) window.addEventListener("pointermove", move)
    document.addEventListener("visibilitychange", start)

    return () => {
      stop()
      window.removeEventListener("pointermove", move)
      document.removeEventListener("visibilitychange", start)
    }
  }, [scene, files, images, paused, fps, speed, dark, reduced])

  return (
    <canvas
      ref={canvas}
      width={1600}
      height={900}
      aria-label="Wallpaper scene"
      className={fit === "Fit"
        ? "size-full object-contain"
        : fit === "Center"
        ? "size-full object-none"
        : "size-full object-cover"}
    />
  )
}

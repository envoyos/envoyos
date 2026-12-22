/**
 * The desktop and editor share the same clock, image decoder and drawing surface.
 * @stability unstable
 * @since 0.0.1
 */
import type { Scene } from "@envoyos/protocol/WallpaperScene"
import { useAtomSet } from "@envoyos/react/Runtime"
import { useMediaQuery } from "@envoyos/ui/media-query"
import { Cause, Exit } from "effect"
import { useEffect, useEffectEvent, useId, useRef, useState } from "react"

import { type Artwork, close, closeUnused, type Decoded, sceneArtworkAtom } from "../atoms/sceneArtwork.ts"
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
  const decoded = useRef<Decoded>(new Map())
  const player = useId()
  const decode = useAtomSet(sceneArtworkAtom(player), { mode: "promiseExit" })

  useEffect(() => {
    if (!paths) return

    let current = true
    const request = { paths: paths.split("\n"), files, previous: decoded.current }

    void decode(request).then((exit) => {
      if (Exit.isFailure(exit)) {
        if (current && !Cause.hasInterruptsOnly(exit.cause)) fail()
        return
      }

      // A superseded call resolves with the newer request's result, which that request commits itself.
      const { loaded } = exit.value

      if (exit.value.request !== request) return
      if (!current) return closeUnused(loaded, decoded.current)

      setImages(new Map([...loaded].map(([path, entry]) => [path, entry.artwork])))
      closeUnused(request.previous, loaded)
      decoded.current = loaded
    })

    return () => {
      current = false
    }
  }, [decode, files, paths])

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

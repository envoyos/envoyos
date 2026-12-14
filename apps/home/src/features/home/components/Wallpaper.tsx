import { useEffect, useRef } from "react"
import { drawScene } from "../model/motion.ts"
import type { usePersonalization } from "./Personalization.tsx"

/** @internal */
export function Wallpaper({ prefs: p }: { prefs: ReturnType<typeof usePersonalization> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const photo = useRef<HTMLImageElement>(null)
  const { scene, motion } = p
  const { speed, paused, disabled } = motion
  const muted = disabled.join(",")
  useEffect(() => {
    const surface = canvas.current
    const image = photo.current
    const context = surface?.getContext("2d")
    const layers = scene.layers.filter((layer) => !muted.split(",").includes(layer))
    if (!context || !surface || !image || paused || !layers.length) return
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0, elapsed = 0, last = 0
    function tick(now: number) {
      if (now - last >= 1000 / 25) {
        elapsed += Math.min(80, now - last) * speed / 100000
        last = now
        if (context) drawScene(context, scene.name, layers, elapsed)
      }
      frame = requestAnimationFrame(tick)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (!surface || !image || !context) return
      context.clearRect(0, 0, surface.width, surface.height)
      if (document.hidden || reduced.matches || !image.complete || !image.naturalWidth) return
      const scale = p.fit === "Center"
        ? 1
        : (p.fit === "Fit" ? Math.min : Math.max)(
          image.clientWidth / image.naturalWidth,
          image.clientHeight / image.naturalHeight
        )
      surface.style.width = image.naturalWidth * scale + "px"
      surface.style.height = image.naturalHeight * scale + "px"
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    const resize = new ResizeObserver(sync)
    resize.observe(image)
    image.addEventListener("load", sync)
    document.addEventListener("visibilitychange", sync)
    reduced.addEventListener("change", sync)
    sync()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      image.removeEventListener("load", sync)
      document.removeEventListener("visibilitychange", sync)
      reduced.removeEventListener("change", sync)
      context.clearRect(0, 0, surface.width, surface.height)
    }
  }, [scene, paused, speed, muted, p.fit])
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 -z-10 pointer-events-none select-none"
      style={{ filter: p.dim || p.blur ? "brightness(" + (100 - p.dim) + "%) blur(" + p.blur + "px)" : undefined }}
    >
      <img
        key={scene.name}
        ref={photo}
        src={scene.image}
        alt=""
        fetchPriority="high"
        className="size-full"
        style={{ objectFit: p.fit === "Fit" ? "contain" : p.fit === "Center" ? "none" : "cover" }}
      />
      {scene.layers.length > 0 && !paused && (
        <canvas
          ref={canvas}
          width={1350}
          height={759}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        />
      )}
    </div>
  )
}

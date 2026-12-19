import { lazy, memo, Suspense, useLayoutEffect, useRef } from "react"
import type { Wallpaper as Scene } from "../model/gallery.ts"
import { Playback } from "../scenes/Motion.tsx"
import type { usePersonalization } from "./Personalization.tsx"

/** @internal */
export const Landscape = memo(function Landscape({ scene, fit, paused, speed, muted }: {
  scene: Scene
  fit: string
  paused: boolean
  speed: number
  muted: string
}) {
  // Preserve the scene time when React replaces a timeline to remove a running SMIL interval.
  const elapsed = useRef(0)
  const root = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const svg = root.current
    if (!svg) return
    svg.setCurrentTime(elapsed.current * 100 / speed)
    const reduced = matchMedia("(prefers-reduced-motion: reduce)")
    function playback() {
      if (!svg) return
      if (document.hidden || paused || reduced.matches) svg.pauseAnimations()
      else svg.unpauseAnimations()
    }
    playback()
    document.addEventListener("visibilitychange", playback)
    reduced.addEventListener("change", playback)
    return () => {
      elapsed.current = svg.getCurrentTime() * speed / 100
      document.removeEventListener("visibilitychange", playback)
      reduced.removeEventListener("change", playback)
    }
  }, [paused, speed, muted])
  if (!scene.art) {
    return (
      <img
        alt=""
        src={scene.thumbnail}
        className="size-full"
        style={{ objectFit: fit === "Center" ? "none" : fit === "Fit" ? "contain" : "cover" }}
      />
    )
  }
  const focus = (scene.focus ?? 50) + "%"
  return (
    <svg
      key={speed + ":" + muted}
      ref={root}
      data-scene={scene.name}
      className={fit === "Center"
        ? "absolute top-1/2 left-1/2 h-[900px] w-[1600px] -translate-x-1/2 -translate-y-1/2"
        : fit === "Fill"
        ? "absolute h-full w-full min-w-[177.778dvh]"
        : "size-full"}
      style={fit === "Fill" ? { left: focus, translate: "-" + focus } : undefined}
      viewBox="0 0 1600 900"
      preserveAspectRatio={fit === "Fill" ? "xMidYMid slice" : "xMidYMid meet"}
    >
      <Playback value={{ speed, disabled: new Set(muted.split(",")) }}>
        <scene.art />
      </Playback>
    </svg>
  )
})

const Player = lazy(() =>
  import("../../wallpapers/components/Media.tsx").then((module) => ({ default: module.Player }))
)

/** @internal */
export function Wallpaper({ prefs: p }: { prefs: ReturnType<typeof usePersonalization> }) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 -z-10 pointer-events-none select-none overflow-hidden"
      style={{ filter: p.dim || p.blur ? "brightness(" + (100 - p.dim) + "%) blur(" + p.blur + "px)" : undefined }}
    >
      {p.artwork ?
        (
          <Suspense fallback={null}>
            <Player key={p.artwork.id} item={p.artwork} prefs={p} paused={p.motion.paused} speed={p.motion.speed} />
          </Suspense>
        ) :
        (
          <Landscape
            key={p.scene.name}
            scene={p.scene}
            fit={p.fit}
            paused={p.power === "Low" || p.motion.paused || !p.motion.layers.length}
            speed={p.motion.speed}
            muted={p.motion.disabled.join(",")}
          />
        )}
    </div>
  )
}

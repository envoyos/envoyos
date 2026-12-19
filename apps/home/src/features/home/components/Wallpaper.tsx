/**
 * Play only the selected wallpaper, with an independent timeline for library previews.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, memo, Suspense, useLayoutEffect, useMemo, useRef, useState } from "react"

import { useSuspended } from "../../wallpapers/hooks/useSuspended.ts"
import type { Wallpaper as Scene } from "../model/gallery.ts"
import { Surface } from "../paint/Surface.tsx"
import { Playback } from "../scenes/Motion.tsx"
import type { usePersonalization } from "./Personalization.tsx"

interface Props {
  scene: Scene
  fit: string
  paused: boolean
  speed: number
  muted: string
  onTimeline?: ((seconds: number) => void) | undefined
  lowPower?: boolean
  fps?: number
}

/** @internal */
export const Landscape = memo(
  function Landscape({ scene, fit, paused, speed, muted, fps = 30, onTimeline, lowPower }: Props) {
    const suspended = useSuspended()
    const disabled = useMemo(() => new Set(muted.split(",")), [muted])
    const stopped = paused || suspended || !!lowPower || scene.layers.every((layer) => disabled.has(layer))
    const [fallback, fail] = useState(false)
    const elapsed = useRef(0)
    const root = useRef<SVGSVGElement>(null)

    useLayoutEffect(() => {
      const svg = root.current

      if (!svg) return

      // The browser otherwise advances SMIL on every display refresh, even on 144 Hz panels.
      svg.pauseAnimations()
      svg.setCurrentTime(elapsed.current)

      if (stopped) return

      const start = performance.now()
      const from = elapsed.current
      const interval = 1000 / fps
      let next = start + interval
      let frame = requestAnimationFrame(tick)

      function tick(now: number) {
        if (!svg) return

        if (now + 1 >= next) {
          elapsed.current = from + (now - start) * speed / 100000
          svg.setCurrentTime(elapsed.current)
          next += interval * Math.max(1, Math.floor((now + 1 - next) / interval) + 1)
        }

        frame = requestAnimationFrame(tick)
      }

      return () => cancelAnimationFrame(frame)
    }, [stopped, speed, muted, fps, scene, fallback])

    if (scene.id && (!fallback || scene.id === "horizon")) {
      const width = fit === "Fit"
        ? "min(100cqw, 177.778cqh)"
        : fit === "Center"
        ? "1600px"
        : "max(100cqw, 177.778cqh)"
      const focus = (fit === "Fill" ? scene.focus ?? 50 : 50) + "%"
      const top = fit === "Fill" && scene.id === "horizon" ? "35.65%" : "50%"

      return (
        <div data-scene={scene.name} className="relative size-full overflow-hidden [container-type:size]">
          <div
            className="absolute aspect-video"
            style={{ width, left: focus, top, translate: "-" + focus + " -" + top }}
          >
            <img alt="" src={scene.thumbnail} className="size-full object-cover object-[80%_center]" />
            {!fallback && !(lowPower && scene.id === "horizon") && (
              <Surface
                id={scene.id}
                onTimeline={onTimeline}
                speed={speed}
                fps={fps}
                muted={muted}
                paused={stopped}
                fallback={() => fail(true)}
              />
            )}
          </div>
        </div>
      )
    }

    if (!scene.art) {
      return (
        <img
          alt=""
          src={scene.thumbnail}
          className="size-full"
          style={{
            objectPosition: fit === "Fill" ? (scene.focus ?? 50) + "% 50%" : "center",
            objectFit: fit === "Center" ? "none" : fit === "Fit" ? "contain" : "cover"
          }}
        />
      )
    }

    const focus = (scene.focus ?? 50) + "%"

    return (
      <svg
        key={muted}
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
        <Playback value={disabled}>
          <scene.art />
        </Playback>
      </svg>
    )
  }
)

const Player = lazy(() =>
  import("../../wallpapers/components/Media.tsx").then((module) => ({ default: module.Player }))
)

/** @internal */
export function Wallpaper(
  { prefs: p, covered = false, onTimeline }: {
    prefs: ReturnType<typeof usePersonalization>
    covered?: boolean
    onTimeline?: (seconds: number) => void
  }
) {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 -z-10 pointer-events-none select-none overflow-hidden"
      style={{ filter: p.dim || p.blur ? "brightness(" + (100 - p.dim) + "%) blur(" + p.blur + "px)" : undefined }}
    >
      {p.artwork ?
        (
          <Suspense fallback={null}>
            <Player
              key={p.artwork.id}
              item={p.artwork}
              prefs={p}
              paused={covered || p.motion.paused}
              speed={p.motion.speed}
            />
          </Suspense>
        ) :
        (
          <Landscape
            key={p.scene.name}
            scene={p.scene}
            fit={p.fit}
            onTimeline={onTimeline}
            fps={p.fps}
            lowPower={p.power === "Low"}
            paused={covered || p.motion.paused}
            speed={p.motion.speed}
            muted={p.motion.disabled.join(",")}
          />
        )}
    </div>
  )
}

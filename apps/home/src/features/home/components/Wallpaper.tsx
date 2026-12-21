/**
 * Play only the selected wallpaper, with an independent timeline for library previews.
 * @stability unstable
 * @since 0.0.1
 */
import { lazy, memo, Suspense, useMemo, useState } from "react"

import { useSource } from "../../wallpapers/hooks/useSource.ts"
import { useSuspended } from "../../wallpapers/hooks/useSuspended.ts"
import type { usePersonalization } from "../hooks/usePersonalization.ts"
import type { Poster, Wallpaper as Scene } from "../model/gallery.ts"
import { Surface } from "../paint/Surface.tsx"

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
    const [unavailable, fail] = useState<ReadonlyMap<string, Blob>>()
    const poster = useSource(scene.files?.get("preview.webp"))
    const gpu = scene.id === "horizon" || scene.id === "orbit"

    if (scene.id) {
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
            <img alt="" src={poster || scene.thumbnail} className="size-full object-cover object-[80%_center]" />
            {scene.files && scene.files !== unavailable && !(lowPower && gpu) && (
              <Surface
                id={scene.id}
                files={scene.files}
                onTimeline={onTimeline}
                speed={speed}
                fps={fps}
                muted={muted}
                paused={stopped}
                fallback={() => fail(scene.files)}
              />
            )}
          </div>
        </div>
      )
    }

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
)

/**
 * The last painted wallpaper's still image, shown while the desktop reads its packs and preferences.
 * @internal
 */
export function LastWallpaper({ poster }: { poster: Poster }) {
  return <Landscape scene={poster.scene} fit={poster.fit} paused speed={100} muted="" />
}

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
  if (p.scenePending && !p.poster) return null

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 -z-10 pointer-events-none select-none overflow-hidden"
      style={{ filter: p.dim || p.blur ? "brightness(" + (100 - p.dim) + "%) blur(" + p.blur + "px)" : undefined }}
    >
      {p.scenePending && p.poster ?
        <LastWallpaper poster={p.poster} />
        : p.artwork ?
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

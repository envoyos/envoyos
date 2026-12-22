/**
 * Aspect ratio example: a square cover, a 4:3 photo and a 16:9 video that hold their shape at any width.
 * @stability unstable
 * @since 0.0.1
 */
import { useState } from "react"

import { AspectRatio } from "@envoyos/ui/aspect-ratio"
import { Badge } from "@envoyos/ui/badge"
import { ImageIcon, MusicIcon, PauseIcon, PlayIcon } from "@envoyos/ui/icons"

/**
 * A square cover, a 4:3 photo and a 16:9 video that hold their shape at any width.
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export default function Ratios() {
  const [playing, setPlaying] = useState(false)

  return (
    <div className="grid w-full grid-cols-1 items-end gap-6 sm:grid-cols-3">
      <figure className="flex flex-col gap-2">
        <AspectRatio ratio={1} className="rounded-lg">
          <div className="grid place-items-center rounded-lg bg-linear-to-br from-accent-200 to-accent-50 text-accent-700">
            <MusicIcon aria-hidden="true" className="size-8" />
          </div>
        </AspectRatio>
        <figcaption className="text-xs text-fg-muted">1 / 1, cover</figcaption>
      </figure>

      <figure className="flex flex-col gap-2">
        <AspectRatio ratio={4 / 3} className="rounded-lg">
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg bg-accent-100 text-accent-700">
            <ImageIcon aria-hidden="true" className="size-6" />
            <span className="text-sm font-medium">launch-photo.jpg</span>
          </div>
        </AspectRatio>
        <figcaption className="text-xs text-fg-muted">4 / 3, photo</figcaption>
      </figure>

      <figure className="flex flex-col gap-2">
        <AspectRatio ratio={16 / 9} className="rounded-lg">
          <div className="relative grid place-items-center rounded-lg bg-linear-to-br from-[#343844] to-[#18191d] text-white">
            <button
              type="button"
              onClick={() => setPlaying(!playing)}
              aria-label={playing ? "Pause" : "Play"}
              className="grid size-12 place-items-center rounded-full bg-white/20 backdrop-blur-md transition-[background-color,scale] hover:bg-white/30 active:scale-95 focus-ring"
            >
              {playing
                ? <PauseIcon aria-hidden="true" className="size-5" />
                : <PlayIcon aria-hidden="true" className="size-5" />}
            </button>
            <Badge tone="glass" size="sm" dot={playing ? "pulse" : false} className="absolute right-3 bottom-3">
              {playing ? "Playing" : "4:12"}
            </Badge>
          </div>
        </AspectRatio>
        <figcaption className="text-xs text-fg-muted">16 / 9, video</figcaption>
      </figure>
    </div>
  )
}

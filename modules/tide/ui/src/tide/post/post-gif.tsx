import { useCallback, useEffect, useRef, useState } from "react"

import type { XMedia } from "@envoyos/tide-domain/x/XPost"
import { PlayIcon } from "lucide-react"
import { useReducedMotion } from "motion/react"
import { useIntersectionObserver } from "usehooks-ts"

import { videoSource } from "./media-sources.ts"

type Gif = Extract<XMedia, { readonly kind: "video" | "gif" }>

/**
 * X's GIFs are short muted MP4s: this one loops only while half of it is on screen. Under reduced motion it holds
 * still on its poster until pressed.
 */
export function PostGif({ gif }: { readonly gif: Gif }) {
  const reduced = useReducedMotion() ?? false
  const video = useRef<HTMLVideoElement>(null)
  const [chosen, setChosen] = useState(false)
  const { ref, isIntersecting } = useIntersectionObserver({ threshold: 0.5 })
  const source = videoSource(gif.variants, 720)
  const moving = isIntersecting && (chosen || !reduced)

  useEffect(() => {
    const element = video.current
    if (element === null) {
      return
    }
    if (moving) {
      // A play interrupted by scrolling away rejects; the next time it shows, it plays again.
      element.play().catch(() => element.pause())
    } else {
      element.pause()
    }
  }, [moving])

  const toggle = useCallback(() => setChosen((value) => !value), [])

  return (
    <div ref={ref} className="relative size-full">
      <video
        ref={video}
        poster={gif.posterUrl}
        {...(source === null ? {} : { src: source.url })}
        muted
        loop
        playsInline
        preload="none"
        aria-label={gif.altText ?? "GIF"}
        className="size-full object-cover"
      />
      {reduced ?
        (
          <button
            type="button"
            onClick={toggle}
            aria-pressed={chosen}
            aria-label={chosen ? "Pause GIF" : "Play GIF"}
            className="absolute inset-0 grid place-items-center outline-none focus-ring"
          >
            {chosen ? null : (
              <span className="grid size-11 place-items-center rounded-full bg-black/60 text-white">
                <PlayIcon aria-hidden="true" className="size-5 translate-x-px fill-current" />
              </span>
            )}
          </button>
        ) :
        null}
      <span className="pointer-events-none absolute bottom-2 left-2 rounded-[5px] bg-black/70 px-1.5 py-0.5 text-[11px] leading-4 font-semibold tracking-[0.04em] text-white">
        GIF
      </span>
    </div>
  )
}

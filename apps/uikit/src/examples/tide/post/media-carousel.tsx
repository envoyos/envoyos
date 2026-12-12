import { type RefObject, useCallback, useMemo, useRef, useState } from "react"

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { useReducedMotion } from "motion/react"
import { useEventListener, useResizeObserver } from "usehooks-ts"
import type { XMedia } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { PostGif } from "./post-gif.tsx"
import { PostPhoto } from "./post-photo.tsx"
import { PostVideo } from "./post-video.tsx"

// Each item keeps its own shape within these bounds, at the row's height.
const RATIO = { min: 3 / 4, max: 16 / 9 } as const

const ratioOf = (media: XMedia): number =>
  media.width > 0 && media.height > 0 ?
    Math.min(RATIO.max, Math.max(RATIO.min, media.width / media.height)) :
    1

const ARROW =
  "absolute top-1/2 z-10 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/75 text-white shadow-sm outline-none backdrop-blur-sm transition-[opacity,scale,background-color] duration-150 ease-quick-out hover:bg-black/85 focus-visible:shadow-[0_0_0_2px_#fff] active:scale-95 motion-reduce:transition-none"

type Edges = { readonly back: boolean; readonly next: boolean }

/**
 * Several photos or videos in a row that scrolls sideways, as X shows them inside a quoted post: each at the row's
 * height in its own shape, snapping into place, with arrows to step through on a pointer and a swipe on touch. Every
 * box is sized before anything loads.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function MediaCarousel(
  { media, className }: { readonly media: ReadonlyArray<XMedia>; readonly className?: string }
) {
  const row = useRef<HTMLDivElement>(null)
  const scroller = row as RefObject<HTMLDivElement>
  const reduced = useReducedMotion() ?? false
  const shapes = useMemo(() => media.map((item) => ({ aspectRatio: String(ratioOf(item)) })), [media])
  const [edges, setEdges] = useState<Edges>({ back: false, next: media.length > 1 })

  const measure = useCallback(() => {
    const element = row.current
    if (element === null) return
    const back = element.scrollLeft > 4
    const next = element.scrollLeft + element.clientWidth < element.scrollWidth - 4
    setEdges((before) => before.back === back && before.next === next ? before : { back, next })
  }, [])
  useEventListener("scroll", measure, scroller, { passive: true })
  useResizeObserver({ ref: scroller, onResize: measure })

  const step = useCallback((direction: 1 | -1) => {
    const element = row.current
    if (element === null) return
    element.scrollBy({ left: direction * element.clientWidth * 0.8, behavior: reduced ? "auto" : "smooth" })
  }, [reduced])
  const back = useCallback(() => step(-1), [step])
  const next = useCallback(() => step(1), [step])

  return (
    <div data-slot="media-carousel" className={cn("group/carousel relative", className)}>
      <div
        ref={row}
        className="flex h-[200px] snap-x snap-mandatory scroll-px-3 gap-2 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none] sm:h-[260px] [&::-webkit-scrollbar]:hidden"
      >
        {media.map((item, index) => (
          <div
            key={item.mediaKey}
            style={shapes[index]}
            className="relative h-full shrink-0 snap-start overflow-hidden rounded-2xl bg-bg-3 outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
          >
            {item.kind === "photo" ?
              <PostPhoto url={item.url} width={item.width} alt={item.altText} sizes="360px" /> :
              item.kind === "gif" ?
              <PostGif gif={item} /> :
              <PostVideo video={item} />}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={back}
        aria-label="Previous"
        tabIndex={edges.back ? 0 : -1}
        className={cn(ARROW, "left-5", edges.back ? "max-sm:hidden" : "pointer-events-none opacity-0")}
      >
        <ChevronLeftIcon aria-hidden="true" className="size-5" strokeWidth={2.4} />
      </button>
      <button
        type="button"
        onClick={next}
        aria-label="Next"
        tabIndex={edges.next ? 0 : -1}
        className={cn(ARROW, "right-5", edges.next ? "max-sm:hidden" : "pointer-events-none opacity-0")}
      >
        <ChevronRightIcon aria-hidden="true" className="size-5" strokeWidth={2.4} />
      </button>
    </div>
  )
}

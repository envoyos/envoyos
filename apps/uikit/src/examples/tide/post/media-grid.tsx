import { useCallback, useMemo, useState } from "react"

import type { XMedia } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { PostGif } from "./post-gif.tsx"
import { PostPhoto } from "./post-photo.tsx"
import { PostVideo } from "./post-video.tsx"

// X's layouts: one item keeps its own shape (within these bounds), two to four share a 16:9 frame.
const SINGLE_RATIO = { min: 3 / 4, max: 2 } as const

const CELLS: Readonly<Record<2 | 3 | 4, ReadonlyArray<string>>> = {
  2: ["", ""],
  3: ["row-span-2", "", ""],
  4: ["", "", "", ""]
}

const SIZES = { single: "(min-width: 640px) 560px, 100vw", shared: "(min-width: 640px) 280px, 50vw" } as const

function MediaItem({ media, sizes }: { readonly media: XMedia; readonly sizes: string }) {
  if (media.kind === "photo") {
    return <PostPhoto url={media.url} width={media.width} alt={media.altText} sizes={sizes} />
  }
  return media.kind === "gif" ? <PostGif gif={media} /> : <PostVideo video={media} />
}

/**
 * A post's photos, videos and GIFs laid out as X lays them out, each box sized before anything loads so the card
 * never moves. Sensitive media stays blurred until asked for.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function MediaGrid({
  media,
  sensitive = false,
  className
}: {
  readonly media: ReadonlyArray<XMedia>
  readonly sensitive?: boolean
  readonly className?: string
}) {
  const [revealed, setRevealed] = useState(!sensitive)
  const reveal = useCallback(() => setRevealed(true), [])
  const shown = media.slice(0, 4)
  const first = shown[0]
  const frame = useMemo(() => {
    if (first === undefined || shown.length > 1) {
      return { aspectRatio: "16 / 9" }
    }
    const ratio = first.width > 0 && first.height > 0 ? first.width / first.height : 16 / 9
    return { aspectRatio: String(Math.min(SINGLE_RATIO.max, Math.max(SINGLE_RATIO.min, ratio))) }
  }, [first, shown.length])

  if (first === undefined) {
    return null
  }
  const cells = shown.length === 1 ? [""] : CELLS[shown.length as 2 | 3 | 4]
  return (
    <div
      data-slot="media-grid"
      data-count={shown.length}
      style={frame}
      className={cn(
        "relative grid w-full gap-0.5 overflow-hidden rounded-2xl outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10",
        shown.length > 1 && "grid-cols-2",
        shown.length > 2 && "grid-rows-2",
        className
      )}
    >
      {shown.map((item, index) => (
        <div
          key={item.mediaKey}
          className={cn("relative min-h-0 overflow-hidden bg-bg-3", cells[index], !revealed && "blur-2xl")}
          {...(revealed ? {} : { inert: true })}
        >
          <MediaItem media={item} sizes={shown.length === 1 ? SIZES.single : SIZES.shared} />
        </div>
      ))}
      {revealed ? null : (
        <div className="absolute inset-0 grid place-items-center bg-black/30">
          <button
            type="button"
            onClick={reveal}
            className="h-9 rounded-full bg-black/70 px-4 text-[14px] font-semibold text-white backdrop-blur-sm transition-[scale,background-color] duration-150 ease-quick-out outline-none hover:bg-black/80 focus-visible:shadow-[0_0_0_2px_#fff] active:scale-96"
          >
            Show sensitive media
          </button>
        </div>
      )}
    </div>
  )
}

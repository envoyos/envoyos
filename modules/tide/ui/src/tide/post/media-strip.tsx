import type { XMedia } from "@envoyos/tide-domain/x/XPost"
import { PlayIcon } from "lucide-react"

import { cn } from "../../lib/cn.ts"
import { PostPhoto } from "./post-photo.tsx"

/** A post's media as a row of small squares, for compact cards: photos, and posters marked as playable. */
export function MediaStrip(
  { media, className }: { readonly media: ReadonlyArray<XMedia>; readonly className?: string }
) {
  if (media.length === 0) {
    return null
  }
  return (
    <ul className={cn("flex gap-1.5", className)}>
      {media.slice(0, 4).map((item) => (
        <li
          key={item.mediaKey}
          className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-bg-3 outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
        >
          <PostPhoto
            url={item.kind === "photo" ? item.url : item.posterUrl}
            width={item.width}
            alt={item.altText}
            sizes="56px"
          />
          {item.kind === "photo" ?
            null :
            (
              <span className="absolute inset-0 grid place-items-center bg-black/20 text-white">
                <PlayIcon aria-label={item.kind === "gif" ? "GIF" : "Video"} className="size-4 fill-current" />
              </span>
            )}
        </li>
      ))}
    </ul>
  )
}

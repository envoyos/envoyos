import { useMemo } from "react"

import { renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { format, isToday } from "date-fns"
import * as DateTime from "effect/DateTime"
import { PlayIcon } from "lucide-react"
import type { VideoWatched } from "../../domain/activity/Activity.ts"

import { Avatar } from "@envoyos/ui/avatar"
import { cn } from "@envoyos/ui/lib/cn"
import { unescapeText } from "../../domain/x/XPost.ts"
import { avatarSource } from "../post/media-sources.ts"
import { PostPhoto } from "../post/post-photo.tsx"
import { clock } from "../time-words.ts"

/**
 * How far a video was watched, in words: "To the end", "0:12 of 1:04", "0:12".
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const watchDepth = (video: Pick<VideoWatched, "furthestS" | "durationS" | "ended">): string =>
  video.ended ?
    "To the end" :
    video.durationS === null ?
    clock(video.furthestS) :
    `${clock(video.furthestS)} of ${clock(video.durationS)}`

const share = (video: Pick<VideoWatched, "furthestS" | "durationS" | "ended">): number =>
  video.ended
    ? 1
    : video.durationS === null || video.durationS <= 0
    ? 0
    : Math.min(1, video.furthestS / video.durationS)

/**
 * A video watched on X: its poster with how far it was played drawn along the bottom, whose it was and its opening
 * words, and the depth in words. With `link` the row opens the post in tide.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function VideoWatchRow({
  video,
  link,
  className
}: {
  readonly video: VideoWatched
  readonly link?: RenderProp
  readonly className?: string
}) {
  const post = video.post?.post ?? null
  const author = video.post?.author ?? null
  const media = post?.media.flatMap((item) => item.kind === "photo" ? [] : [item])[0]
  const watched = share(video)
  const progress = useMemo(() => ({ width: `${watched * 100}%` }), [watched])
  const at = DateTime.toDate(video.at)
  const depth = watchDepth(video)

  return (
    <li
      data-slot="video-watch-row"
      className={cn(
        "relative grid grid-cols-[120px_minmax(0,1fr)] items-start gap-3.5 py-3 sm:grid-cols-[152px_minmax(0,1fr)]",
        link !== undefined &&
          "has-[a[data-slot=video-open]:focus-visible]:rounded-[8px] has-[a[data-slot=video-open]:focus-visible]:shadow-focus [&>*:not(a)]:pointer-events-none [&>*:not(a)]:relative",
        className
      )}
    >
      {link === undefined ? null : renderElement("a", {
        "data-slot": "video-open",
        "aria-label": author === null ? "Open the video's post" : `Open the video by @${author.handle}`,
        className: "absolute -inset-x-2 inset-y-0 rounded-[8px] outline-none hover:bg-bg-3/50"
      }, link)}
      <div className="relative aspect-video overflow-hidden rounded-[8px] bg-bg-3 outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10">
        {media === undefined ?
          null :
          <PostPhoto url={media.posterUrl} width={media.width} alt={null} sizes="152px" className="absolute inset-0" />}
        <span className="absolute inset-0 grid place-items-center bg-black/15">
          <span className="grid size-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <PlayIcon aria-hidden="true" className="size-3.5 translate-x-px fill-current" />
          </span>
        </span>
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-white/35">
          <span className="block h-full bg-accent" style={progress} />
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-center gap-1.5 text-[14px] leading-5">
          <Avatar
            name={author?.name ?? "?"}
            size="xs"
            {...(author?.avatarUrl ? { src: avatarSource(author.avatarUrl, 20) } : {})}
          />
          <span className="truncate font-semibold text-fg">{author?.name ?? "Unknown account"}</span>
          <time dateTime={at.toISOString()} className="ms-auto shrink-0 text-[13px] text-fg-muted tabular">
            {format(at, isToday(at) ? "HH:mm" : "d MMM")}
          </time>
        </div>
        {post === null ?
          null :
          <p className="line-clamp-2 text-[14px] leading-5 text-fg text-pretty">{unescapeText(post.text)}</p>}
        <p className="text-[13px] leading-[18px] text-fg-muted tabular">
          <span className={cn(video.ended && "font-medium text-valid-fg")}>{depth}</span>
          {video.plays > 1 ? `, played ${video.plays} times` : ""}
        </p>
      </div>
    </li>
  )
}

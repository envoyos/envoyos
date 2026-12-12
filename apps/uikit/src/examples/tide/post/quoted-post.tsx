import type { XPost } from "../../domain/x/XPost.ts"
import type { XUser } from "../../domain/x/XUser.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { ArticleCard } from "./article-card.tsx"
import { MediaCarousel } from "./media-carousel.tsx"
import { MediaGrid } from "./media-grid.tsx"
import { PostAvatar } from "./post-avatar.tsx"
import { PostByline, postUrl } from "./post-byline.tsx"
import { PostPhoto } from "./post-photo.tsx"
import { PostText } from "./post-text.tsx"

// Over the frame, under its content; the content lets presses through except on its own links and controls.
const OPENER = "absolute inset-0 rounded-[inherit] outline-none focus-visible:shadow-focus"
const ABOVE_OPENER =
  "pointer-events-none relative [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_video]:pointer-events-auto"

/** The first photo or poster, as the small square X puts beside a quote's text when the post above has media. */
function Thumbnail({ post }: { readonly post: XPost }) {
  const first = post.media[0]
  if (first === undefined) return null
  return (
    <div className="relative size-[88px] shrink-0 overflow-hidden rounded-xl bg-bg-3 outline-1 -outline-offset-1 outline-black/10 sm:size-[112px] dark:outline-white/10">
      <PostPhoto
        url={first.kind === "photo" ? first.url : first.posterUrl}
        width={first.width}
        alt={first.altText}
        sizes="112px"
      />
    </div>
  )
}

/**
 * A quoted post inside another, as X embeds it: the author's image and byline, the text cut at four lines, then its
 * media. One photo or video runs to the frame's edges; several scroll sideways; an article shows its card. When the
 * post above has its own media (`small`), the quote's media shrinks to a square beside its text. Pressing anywhere
 * else opens it on X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function QuotedPost({
  post,
  author,
  now,
  small = false,
  className
}: {
  readonly post: XPost
  readonly author: XUser | null
  readonly now: Date
  readonly small?: boolean
  readonly className?: string
}) {
  const media = post.media
  const beside = small && media.length > 0
  const article = post.article

  return (
    <div
      data-slot="quoted-post"
      className={cn(
        "relative overflow-hidden rounded-2xl shadow-hairline transition-[background-color] duration-150 ease-quick-out hover:bg-hover/50",
        className
      )}
    >
      <a
        href={postUrl(post, author)}
        target="_blank"
        rel="noreferrer"
        aria-label={author === null ? "Open the quoted post on X" : `Open the quoted post by @${author.handle} on X`}
        className={OPENER}
      />
      <div className={cn("flex flex-col", ABOVE_OPENER)}>
        <div className="flex min-w-0 items-center gap-1 px-3 pt-3">
          <PostAvatar author={author} size="xs" className="me-0.5" />
          <PostByline post={post} author={author} now={now} />
        </div>
        <div className="flex gap-3 px-3 pt-1 pb-3">
          {beside ? <Thumbnail post={post} /> : null}
          <PostText post={post} clamp className="min-w-0" />
        </div>
        {beside ? null : article !== null ?
          (
            <ArticleCard
              article={article}
              href={postUrl(post, author)}
              bare
              className="shadow-[0_-1px_0_var(--color-border)]"
            />
          ) :
          media.length === 1 ?
          <MediaGrid media={media} sensitive={post.sensitive} className="rounded-none outline-0" /> :
          media.length > 1 ?
          <MediaCarousel media={media} className="pb-3" /> :
          null}
      </div>
    </div>
  )
}

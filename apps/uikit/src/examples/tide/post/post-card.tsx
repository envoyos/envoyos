import { type ReactNode, useCallback, useState } from "react"

import { mergeProps, renderElement, type RenderProp } from "@ui-sdk/react/primitive"
import { SparklesIcon } from "lucide-react"
import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"
import type { XPost } from "../../domain/x/XPost.ts"
import type { XUser } from "../../domain/x/XUser.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import { Tooltip, TooltipContent, TooltipTrigger } from "@envoyos/ui/tooltip"
import { type AccountRef, AccountStack } from "../account-avatar.tsx"
import { MediaStrip } from "./media-strip.tsx"
import { PostAvatar } from "./post-avatar.tsx"
import { PostBody } from "./post-body.tsx"
import { PostByline } from "./post-byline.tsx"
import { PostMetrics } from "./post-metrics.tsx"
import { PostText } from "./post-text.tsx"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface PostCardProps {
  readonly card: PostCardData
  /** `compact` for lists beside other content: clamped text, media as small squares, the quote as one line. */
  readonly variant?: "full" | "compact"
  /** The user's accounts whose feeds showed the post. */
  readonly seenBy?: ReadonlyArray<AccountRef>
  /** When ages are measured from; now by default. */
  readonly now?: Date
  /**
   * Opens the post in tide: a link (a router's `<Link>` as an element, or a render function) laid over the whole
   * card, under its own links, media and buttons, so a press anywhere else opens it.
   */
  readonly link?: RenderProp
  /** A line above the byline that says why the post is here: "Read for 42 s", "Bookmarked by @maya". */
  readonly context?: ReactNode
  /** Ask tide about the post: a quiet button at the end of its counts. */
  readonly onAsk?: () => unknown
  readonly className?: string
}

// Over the card, under its content; the content lets presses through except on its own controls.
const OPENER = "absolute inset-0 rounded-[inherit] outline-none"
const ABOVE_OPENER =
  "pointer-events-none relative [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_video]:pointer-events-auto [&_[role=button]]:pointer-events-auto"
const OPENABLE = "relative has-[a[data-slot=post-open]:focus-visible]:shadow-focus"

function Opener({ link, author }: { readonly link: RenderProp; readonly author: XUser | null }) {
  return renderElement("a", {
    "data-slot": "post-open",
    "aria-label": author === null ? "Open the post" : `Open the post by @${author.handle}`,
    className: OPENER
  }, link)
}

function Context({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-[13px] leading-[18px] font-medium text-fg-muted [&_svg]:size-3.5 [&_svg]:shrink-0">
      {children}
    </div>
  )
}

function ReplyingTo({ post }: { readonly post: XPost }) {
  if (post.replyTo === null) {
    return null
  }
  const handle = post.replyTo.handle
  return (
    <p className="text-[14px] leading-5 text-fg-muted">
      Replying to {handle === null ? "a post" : (
        <a
          href={`https://x.com/${handle}`}
          target="_blank"
          rel="noreferrer"
          className="rounded-[3px] text-x-link hover:underline focus-ring"
        >
          @{handle}
        </a>
      )}
    </p>
  )
}

const NOBODY: ReadonlyArray<AccountRef> = []

function AskButton({ onAsk }: { readonly onAsk: () => unknown }) {
  const render = useCallback((props: Record<string, unknown>) => (
    <Button
      variant="ghost"
      size="icon-xs"
      shape="pill"
      aria-label="Ask tide about this post"
      {...mergeProps(props, { onClick: onAsk, className: "-my-1 text-fg-muted hover:text-accent-700" })}
    >
      <SparklesIcon aria-hidden="true" />
    </Button>
  ), [onAsk])
  return (
    <Tooltip>
      <TooltipTrigger render={render} />
      <TooltipContent>Ask tide</TooltipContent>
    </Tooltip>
  )
}

/**
 * A post as X shows it: author, text with its links, media, the post it quotes and its link card, then its counts
 * and which of the user's accounts saw it. Everything links out to X; tide never acts on it.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostCard(
  { card, variant = "full", seenBy = NOBODY, now, link, context, onAsk, className }: PostCardProps
) {
  const [opened] = useState(() => new Date())
  const at = now ?? opened
  const { post, author, quoted } = card
  const compact = variant === "compact"
  const footer = (
    <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <PostMetrics counts={post.counts} />
      {seenBy.length === 0 && onAsk === undefined ? null : (
        <div className="ms-auto flex items-center gap-2">
          {seenBy.length === 0 ? null : <AccountStack accounts={seenBy} label="Seen by" />}
          {onAsk === undefined ? null : <AskButton onAsk={onAsk} />}
        </div>
      )}
    </div>
  )

  if (compact) {
    return (
      <article
        data-slot="post-card"
        data-variant="compact"
        className={cn(
          "border-b border-divider bg-bg",
          link !== undefined && OPENABLE,
          className
        )}
      >
        {link === undefined ? null : <Opener link={link} author={author} />}
        <div className={cn("flex flex-col gap-2 p-3.5", link !== undefined && ABOVE_OPENER)}>
          {context === undefined ? null : <Context>{context}</Context>}
          <div className="flex min-w-0 items-center gap-2">
            <PostAvatar author={author} size="xs" />
            <PostByline post={post} author={author} now={at} className="text-[14px]" />
          </div>
          <PostText post={post} clamp className="text-[14px] leading-5" />
          <MediaStrip media={post.media} />
          {quoted === null ? null : (
            <p className="truncate text-[13px] leading-[18px] text-fg-muted">
              Quoting {quoted.author === null ? "a post" : `@${quoted.author.handle}`}
            </p>
          )}
          {footer}
        </div>
      </article>
    )
  }

  return (
    <article
      data-slot="post-card"
      data-variant="full"
      className={cn("border-b border-divider bg-bg", link !== undefined && OPENABLE, className)}
    >
      {link === undefined ? null : <Opener link={link} author={author} />}
      <div
        className={cn("grid grid-cols-[40px_minmax(0,1fr)] gap-x-3 gap-y-2 p-4", link !== undefined && ABOVE_OPENER)}
      >
        {context === undefined ? null : (
          <div className="col-start-2">
            <Context>{context}</Context>
          </div>
        )}
        <PostAvatar author={author} />
        <div className="flex min-w-0 flex-col gap-2.5">
          <div className="flex flex-col gap-0.5">
            <PostByline post={post} author={author} now={at} />
            <ReplyingTo post={post} />
          </div>
          <PostBody card={card} now={at} />
          {footer}
        </div>
      </div>
    </article>
  )
}

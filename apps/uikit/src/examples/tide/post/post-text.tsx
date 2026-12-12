import { useCallback, useMemo, useState } from "react"

import type { XPost } from "../../domain/x/XPost.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { MentionHoverCard } from "./mention-hover-card.tsx"
import { postTextParts } from "./post-segments.ts"

const LINK = "rounded-[3px] text-x-link decoration-x-link/40 underline-offset-2 hover:underline focus-ring"

/**
 * A post's shown text with its links, mentions and tags linked to where X would take you; a mention shows who it names
 * on hover or focus. With `expandable`, a long post (over X's short limit) opens cut at eight lines with X's "Show
 * more" under it.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostText({
  post,
  clamp = false,
  expandable = false,
  className
}: {
  readonly post: Pick<XPost, "text" | "entities" | "displayRange"> & { readonly isLong?: boolean }
  /** Four lines at most, for lists. */
  readonly clamp?: boolean
  readonly expandable?: boolean
  readonly className?: string
}) {
  const parts = useMemo(() => postTextParts(post.text, post.entities, post.displayRange), [post])
  const [expanded, setExpanded] = useState(false)
  const expand = useCallback(() => setExpanded(true), [])
  if (parts.length === 0) {
    return null
  }
  const cut = expandable && post.isLong === true && !expanded
  return (
    <div className="flex min-w-0 flex-col items-start">
      <p
        className={cn(
          "text-[15px] leading-5 whitespace-pre-wrap text-fg [overflow-wrap:anywhere]",
          clamp && "line-clamp-4",
          cut && "line-clamp-8",
          className
        )}
      >
        {parts.map((part, index) =>
          part.href === null ?
            part.text :
            part.mention === undefined ?
            (
              <a
                // Parts never reorder; the index is their identity.
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                href={part.href}
                target="_blank"
                rel="noreferrer"
                className={LINK}
              >
                {part.text}
              </a>
            ) :
            (
              // oxlint-disable-next-line react/no-array-index-key
              <MentionHoverCard key={index} handle={part.mention} className={LINK}>
                {part.text}
              </MentionHoverCard>
            )
        )}
      </p>
      {cut ?
        (
          <button
            type="button"
            onClick={expand}
            className="rounded-[3px] text-[15px] leading-5 text-x-link outline-none hover:underline focus-ring"
          >
            Show more
          </button>
        ) :
        null}
    </div>
  )
}

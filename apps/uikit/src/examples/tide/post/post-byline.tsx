import { format } from "date-fns"
import * as DateTime from "effect/DateTime"
import type { XPost } from "../../domain/x/XPost.ts"
import type { XUser } from "../../domain/x/XUser.ts"

import { cn } from "@envoyos/ui/lib/cn"
import { postAge } from "../time-words.ts"
import { ProfileHoverCard } from "./profile-hover-card.tsx"
import { AffiliateMark, VerifiedMark } from "./x-badges.tsx"

/**
 * A post's own page on X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export const postUrl = (post: Pick<XPost, "id">, author: Pick<XUser, "handle"> | null): string =>
  `https://x.com/${author?.handle ?? "i"}/status/${post.id}`

/**
 * Who wrote a post and when, as X sets it: the name in bold (its profile card on hover), the check in its colour, the
 * organisation's badge, the handle, then the post's age, which links to the post on X.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostByline({
  post,
  author,
  now,
  className
}: {
  readonly post: XPost
  readonly author: XUser | null
  readonly now: Date
  readonly className?: string
}) {
  const at = DateTime.toDate(post.createdAt)
  return (
    <div className={cn("flex min-w-0 items-center gap-1 text-[15px] leading-5", className)}>
      {author === null ?
        <span className="truncate font-semibold text-fg-muted">Unknown account</span> :
        (
          <>
            <ProfileHoverCard
              user={author}
              className="min-w-0 truncate rounded-[3px] font-bold text-fg hover:underline"
            >
              {author.name}
            </ProfileHoverCard>
            <VerifiedMark user={author} />
            <AffiliateMark user={author} />
            <span className="min-w-0 shrink-[2] truncate text-fg-muted">@{author.handle}</span>
          </>
        )}
      <a
        href={postUrl(post, author)}
        target="_blank"
        rel="noreferrer"
        className="ms-1.5 shrink-0 rounded-[3px] text-fg-muted tabular hover:underline focus-ring"
      >
        <time dateTime={at.toISOString()} title={format(at, "EEE d MMM yyyy, HH:mm")}>
          {postAge(at, now)}
        </time>
      </a>
    </div>
  )
}

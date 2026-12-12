import { useState } from "react"

import type { RenderProp } from "@ui-sdk/react/primitive"
import { renderElement } from "@ui-sdk/react/primitive"
import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"
import type { XUser } from "../../domain/x/XUser.ts"

import { Avatar } from "@envoyos/ui/avatar"
import { cn } from "@envoyos/ui/lib/cn"
import type { AccountRef } from "../account-avatar.tsx"
import { avatarSource } from "./media-sources.ts"
import { MediaStrip } from "./media-strip.tsx"
import { PostByline } from "./post-byline.tsx"
import { PostMetrics } from "./post-metrics.tsx"
import { PostText } from "./post-text.tsx"

function ThreadAvatar({ author }: { readonly author: XUser | null }) {
  return (
    <Avatar
      name={author?.name ?? "?"}
      className="size-9"
      {...(author?.avatarUrl ? { src: avatarSource(author.avatarUrl, 36) } : {})}
    />
  )
}

function ThreadPost({
  card,
  account,
  current,
  last,
  link,
  now
}: {
  readonly card: PostCardData
  readonly account: AccountRef | undefined
  readonly current: boolean
  readonly last: boolean
  readonly link: RenderProp | undefined
  readonly now: Date
}) {
  const mine = account !== undefined
  return (
    <li
      aria-current={current ? "true" : undefined}
      className={cn(
        "relative grid grid-cols-[36px_minmax(0,1fr)] gap-x-3 rounded-[12px] px-3 py-3",
        mine && "bg-accent-100/60 shadow-[inset_0_0_0_1px_var(--color-accent-200)] dark:bg-accent-100/40",
        current && !mine && "bg-bg-3/60",
        link !== undefined &&
          "has-[a[data-slot=thread-open]:focus-visible]:shadow-focus [&>*:not(a)]:pointer-events-none [&>*:not(a)]:relative [&_a:not([data-slot=thread-open])]:pointer-events-auto"
      )}
    >
      {link === undefined ? null : renderElement("a", {
        "data-slot": "thread-open",
        "aria-label": card.author === null ? "Open this post" : `Open the post by @${card.author.handle}`,
        className: "absolute inset-0 rounded-[12px] outline-none hover:bg-bg-3/40"
      }, link)}
      <div className="flex flex-col items-center">
        <ThreadAvatar author={card.author} />
        {/* X's rail joining a post to the reply under it. */}
        {last ? null : <span aria-hidden="true" className="-mb-3 mt-1 w-0.5 flex-1 rounded-full bg-border" />}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 pb-0.5">
        {mine ?
          (
            <span className="text-[12px] leading-4 font-semibold text-accent-700 dark:text-accent">
              {`Your account, @${account.handle}`}
            </span>
          ) :
          null}
        <PostByline post={card.post} author={card.author} now={now} className="text-[14px]" />
        <PostText post={card.post} clamp={!current} className="text-[14px] leading-5" />
        <MediaStrip media={card.post.media} />
        <PostMetrics counts={card.post.counts} className="text-[12px]" />
      </div>
    </li>
  )
}

/**
 * A conversation as X threads it, oldest first, joined by its rail: posts by the user's accounts are tinted in the
 * accent and named, and the post being read is marked. `linkOf` opens each other post in tide.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function PostThread({
  posts,
  accounts,
  currentId,
  linkOf,
  now,
  className
}: {
  readonly posts: ReadonlyArray<PostCardData>
  /** The user's accounts by their X user id. */
  readonly accounts: ReadonlyMap<string, AccountRef>
  readonly currentId?: string
  readonly linkOf?: (card: PostCardData) => RenderProp
  readonly now?: Date
  readonly className?: string
}) {
  const [opened] = useState(() => new Date())
  return (
    <ol data-slot="post-thread" className={cn("flex flex-col gap-1", className)}>
      {posts.map((card, index) => (
        <ThreadPost
          key={card.post.id}
          card={card}
          account={accounts.get(card.post.authorId)}
          current={card.post.id === currentId}
          last={index === posts.length - 1}
          link={card.post.id === currentId || linkOf === undefined ? undefined : linkOf(card)}
          now={now ?? opened}
        />
      ))}
    </ol>
  )
}

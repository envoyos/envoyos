import { type ReactNode, useState } from "react"

import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"
import type { Suggestion } from "../../domain/suggestions/Suggestion.ts"

import type { AccountRef } from "../account-avatar.tsx"
import { PostAvatar } from "../post/post-avatar.tsx"
import { PostBody } from "../post/post-body.tsx"
import { PostByline, postUrl } from "../post/post-byline.tsx"
import { PostMetrics } from "../post/post-metrics.tsx"
import { DraftPreview } from "../suggestions/draft-preview.tsx"

/**
 * The post being answered, as X shows it in a timeline: byline, body and its counts.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function AnsweredPost(
  { target, now, action }: { readonly target: PostCardData; readonly now: Date; readonly action?: ReactNode }
) {
  const { post, author } = target
  return (
    <div className="grid grid-cols-[40px_minmax(0,1fr)] gap-x-3">
      <PostAvatar author={author} />
      <div className="flex min-w-0 flex-col">
        <div className="flex min-w-0 items-center justify-between gap-1">
          <PostByline post={post} author={author} now={now} />
          {action}
        </div>
        <PostBody card={target} now={now} className="mt-0.5" />
        <PostMetrics counts={post.counts} layout="row" href={postUrl(post, author)} className="mt-3" />
      </div>
    </div>
  )
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface ReplyBodyProps {
  /** A reply or mention reply suggestion. */
  readonly suggestion: Suggestion
  /** The user's account that replies. */
  readonly account: AccountRef
  /** The post it answers; `null` when tide never saw it. */
  readonly target: PostCardData | null
  /** In lists the post it answers shows above the angle; compact rows leave it out. */
  readonly density: "full" | "compact"
  /** Takes the draft's place while it is edited in place. */
  readonly editor?: ReactNode
  /** When ages are measured from; now by default. */
  readonly now?: Date | undefined
}

/**
 * A reply's body inside a suggestion row: the post it answers as X's timeline shows it (or a line saying tide hasn't
 * seen it), then the angle to type from in the owner's own words and the ready reply, the owner's version first.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function ReplyBody({ suggestion, account, target, density, editor, now }: ReplyBodyProps) {
  const [opened] = useState(() => new Date())
  const at = now ?? opened
  return (
    <div className="flex flex-col gap-3">
      {density === "compact" ? null : target === null ?
        <p className="text-[15px] leading-5 text-fg-muted">A post tide hasn't seen yet. Open it in X to read it.</p> :
        <AnsweredPost target={target} now={at} />}
      <div className="flex flex-col gap-1 border-s-2 border-border ps-3 focus-within:border-accent sm:ms-[52px]">
        {suggestion.why && <p className="text-[13px] leading-[18px] text-fg-muted">{suggestion.why}</p>}
        {editor ?? (
          <DraftPreview
            kind={suggestion.kind}
            account={account}
            draft={suggestion.draft}
            yourDraft={suggestion.yourDraft}
            clamp={density === "compact"}
          />
        )}
      </div>
    </div>
  )
}

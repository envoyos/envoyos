import { useCallback } from "react"

import type { XPostId } from "../../domain/Ids.ts"
import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"
import type { Suggestion } from "../../domain/suggestions/Suggestion.ts"

import { Button } from "@envoyos/ui/button"
import { cn } from "@envoyos/ui/lib/cn"
import type { AccountRef } from "../account-avatar.tsx"
import { PostCard } from "../post/post-card.tsx"
import { DraftPreview } from "./draft-preview.tsx"

/** A candidate a little less alike than this reads "Similar" rather than "Close". */
const CLOSE = 0.8

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface MatchCandidate {
  readonly card: PostCardData
  readonly similarity: number
}

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface MatchQuestionProps {
  readonly suggestion: Suggestion
  readonly account: AccountRef
  /** The candidate posts, most similar first (one or two). */
  readonly candidates: ReadonlyArray<MatchCandidate>
  /** Yes: this is the post. */
  readonly onConfirm: (postId: XPostId) => unknown
  /** No: it isn't. */
  readonly onReject: (postId: XPostId) => unknown
  readonly className?: string
}

function Candidate({ candidate, many, onConfirm }: {
  readonly candidate: MatchCandidate
  readonly many: boolean
  readonly onConfirm: (postId: XPostId) => unknown
}) {
  const confirm = useCallback(() => onConfirm(candidate.card.post.id), [candidate.card.post.id, onConfirm])
  return (
    <li className="flex flex-col gap-2">
      <p className="text-[13px] leading-[18px] font-medium text-fg-muted">
        {candidate.similarity >= CLOSE ? "Close" : "Similar"}
      </p>
      <PostCard card={candidate.card} variant="compact" />
      {many ? <Button size="sm" variant="secondary" onClick={confirm} className="self-start">This one</Button> : null}
    </li>
  )
}

/**
 * "Is this the post?" for one suggestion tide matched without being sure: the draft, small, then each post it may have
 * become, with how alike they read in words (the owner decides, so no score). One candidate asks Yes or No; two ask
 * which one, or Neither, which turns both down.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function MatchQuestion({ suggestion, account, candidates, onConfirm, onReject, className }: MatchQuestionProps) {
  const many = candidates.length > 1
  const confirmOnly = useCallback(() => {
    const [only] = candidates
    if (only !== undefined) onConfirm(only.card.post.id)
  }, [candidates, onConfirm])
  const rejectAll = useCallback(() => {
    for (const candidate of candidates) onReject(candidate.card.post.id)
  }, [candidates, onReject])

  return (
    <section
      data-slot="match-question"
      aria-label={`Is this the post for @${account.handle}?`}
      className={cn("flex flex-col gap-3 rounded-2xl p-4 shadow-hairline", className)}
    >
      <p className="text-[15px] leading-5 font-semibold text-fg">Is this the post?</p>
      <DraftPreview
        kind={suggestion.kind}
        account={account}
        draft={suggestion.yourDraft ?? suggestion.draft}
        clamp
        className="opacity-80"
      />
      <ul className="flex flex-col gap-4">
        {candidates.map((candidate) => (
          <Candidate key={candidate.card.post.id} candidate={candidate} many={many} onConfirm={onConfirm} />
        ))}
      </ul>
      <div className="flex gap-2">
        {many ? null : <Button size="sm" variant="primary" onClick={confirmOnly}>Yes</Button>}
        <Button size="sm" variant="ghost" onClick={rejectAll}>{many ? "Neither" : "No"}</Button>
      </div>
    </section>
  )
}

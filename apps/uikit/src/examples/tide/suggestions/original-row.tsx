import type { ReactNode } from "react"

import type { PostCard as PostCardData } from "../../domain/library/PostCard.ts"
import type { Suggestion } from "../../domain/suggestions/Suggestion.ts"

import type { AccountRef } from "../account-avatar.tsx"
import { AsPost, DraftPreview, type PreviewImage } from "./draft-preview.tsx"

/**
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export interface OriginalBodyProps {
  /** A suggestion of the account's own: a post, thread, quote, article, video idea or visual. */
  readonly suggestion: Suggestion
  /** The user's account that posts it. */
  readonly account: AccountRef
  /** The post a quote embeds; `null` when tide never saw it. */
  readonly target: PostCardData | null
  /** The draft's images; an empty `url` keeps an image's place while its link loads. */
  readonly images: ReadonlyArray<PreviewImage>
  readonly density: "full" | "compact"
  /** Takes the draft's place while it is edited in place. */
  readonly editor?: ReactNode
}

/**
 * A post of the account's own inside a suggestion row: the draft as it will look on X, drawn for its kind (a thread's
 * posts on the rail, a quote's post under it, an article's sections, a video idea's beats, a visual's brief), the
 * owner's version first.
 *
 * @stability unstable
 * @category examples
 * @since 0.0.1
 */
export function OriginalBody({ suggestion, account, target, images, density, editor }: OriginalBodyProps) {
  if (editor !== undefined && editor !== null) return <AsPost account={account} rail={false}>{editor}</AsPost>
  return (
    <DraftPreview
      kind={suggestion.kind}
      account={account}
      draft={suggestion.draft}
      yourDraft={suggestion.yourDraft}
      images={images}
      quoted={suggestion.kind === "quote" ? target : null}
      clamp={density === "compact"}
    />
  )
}

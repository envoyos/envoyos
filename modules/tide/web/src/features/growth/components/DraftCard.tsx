import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { unescapeText } from "@envoyos/tide-domain/x/XPost"
import { DraftDiff } from "@envoyos/tide-ui/tide/results/draft-diff"
import { useMemo } from "react"
import { DataCard } from "../../../components/DataCard.tsx"
import { diffWords } from "../model/diff.ts"

const visibleText = (card: PostCard) =>
  unescapeText(Array.from(card.post.text).slice(card.post.displayRange[0], card.post.displayRange[1]).join(""))

// How the post was matched to its suggestion: the user said so, or it reads the same (exactly, or after edits).
const matchLine = (match: NonNullable<Suggestion["match"]>): string => {
  if (match.by === "owner" || match.similarity === null) return "Linked by you"
  return `${match.similarity === 1 ? "Posted as drafted" : "Edited before posting"}, ${
    Math.round(match.similarity * 100)
  }% the same`
}

/** The suggestion the post came from: the draft (the user's last version of it) beside what went out, word by word. */
export function DraftCard({ suggestion, posted }: { readonly suggestion: Suggestion; readonly posted: PostCard }) {
  const parts = useMemo(
    () => diffWords(textOf(effectiveDraft(suggestion)), visibleText(posted)),
    [posted, suggestion]
  )
  const line = suggestion.match === null ? "From a suggestion" : matchLine(suggestion.match)
  return (
    <DataCard title="Draft and post" line={line}>
      <DraftDiff parts={parts} />
    </DataCard>
  )
}

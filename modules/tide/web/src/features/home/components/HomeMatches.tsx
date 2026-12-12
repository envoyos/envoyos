import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { type MatchCandidate, MatchQuestion } from "@envoyos/tide-ui/tide/suggestions/match-question"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { useMemo } from "react"
import { targetPostAtom } from "../../../atoms/posts.ts"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { useSuggestionMoves } from "../../../hooks/useSuggestionMoves.ts"

const NONE = Atom.make(AsyncResult.success<ReadonlyArray<MatchCandidate>>([]))

// Each candidate's captured post, most similar first; one tide no longer has is left out.
const candidatesAtom = Atom.family((key: string) =>
  Atom.make((get) => {
    const pairs = key.split(",").map((pair) => pair.split("=") as [string, string])
    return AsyncResult.map(
      AsyncResult.all(pairs.map(([id]) => get(targetPostAtom(id as XPostId)))),
      (cards): ReadonlyArray<MatchCandidate> =>
        cards.flatMap((card, index) => card === null ? [] : [{ card, similarity: Number(pairs[index]![1]) }])
    )
  })
)

function MatchItem({ suggestion, account, timeZone }: {
  readonly suggestion: Suggestion
  readonly account: Account
  readonly timeZone: string
}) {
  const ref = useAccountRef(account)
  const { confirmPost, rejectPost } = useSuggestionMoves(suggestion, account, timeZone)
  const key = useMemo(
    () =>
      (suggestion.match?.candidates ?? [])
        .toSorted((a, b) => b.similarity - a.similarity)
        .map((candidate) => `${candidate.postId}=${candidate.similarity}`)
        .join(","),
    [suggestion.match]
  )
  const candidates = useAtomValue(key === "" ? NONE : candidatesAtom(key))
  if (!AsyncResult.isSuccess(candidates) || candidates.value.length === 0) return null
  return (
    <MatchQuestion
      suggestion={suggestion}
      account={ref}
      candidates={candidates.value}
      onConfirm={confirmPost}
      onReject={rejectPost}
    />
  )
}

/** "Is this the post?": one question per suggestion tide matched without being sure. Nothing when there are none. */
export function HomeMatches({ unsure, accounts, timeZone }: {
  readonly unsure: ReadonlyArray<Suggestion>
  readonly accounts: ReadonlyMap<string, Account>
  readonly timeZone: string
}) {
  if (unsure.length === 0) return null
  return (
    <section aria-label="Is this the post?" className="flex flex-col gap-3">
      {unsure.map((suggestion) => {
        const account = accounts.get(suggestion.accountId)
        return account === undefined ?
          null :
          <MatchItem key={suggestion.id} suggestion={suggestion} account={account} timeZone={timeZone} />
      })}
    </section>
  )
}

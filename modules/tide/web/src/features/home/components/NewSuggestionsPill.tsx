import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { NewItemsPill, type PillFace } from "@envoyos/tide-ui/tide/new-items-pill"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback, useMemo } from "react"
import { accountProfilesAtom } from "../../../atoms/accounts.ts"
import { targetOfAtom, targetsReadAtom } from "../../../atoms/posts.ts"

/** The pill shows this many faces at most, as X does. */
const FACES = 3

function useFace(suggestion: Suggestion | undefined, accounts: ReadonlyMap<string, Account>): PillFace | null {
  const target = useAtomValue(targetOfAtom(suggestion ?? { targetPostId: null }))
  const profiles = useAtomValue(accountProfilesAtom)
  if (suggestion === undefined) return null
  const author = AsyncResult.isSuccess(target) ? target.value?.author ?? null : null
  if (author !== null) return { id: suggestion.id, name: author.name, avatarUrl: author.avatarUrl, colour: null }
  // An original has no post to answer: the account it is for stands in.
  const account = accounts.get(suggestion.accountId)
  const profile = profiles.get(suggestion.accountId) ?? null
  return {
    id: suggestion.id,
    name: profile?.name ?? account?.handle ?? "?",
    avatarUrl: profile?.avatarUrl ?? null,
    colour: account?.colour ?? null
  }
}

/**
 * The pill over Home when suggestions arrived while it was open: the faces of who they answer and "New suggestions".
 * It waits until the posts they answer have loaded, so revealing them moves nothing after. Pressing it shows them and
 * goes back to the top.
 */
export function NewSuggestionsPill({
  arrivals,
  accounts,
  onReveal
}: {
  readonly arrivals: ReadonlyArray<Suggestion>
  readonly accounts: ReadonlyArray<Account>
  readonly onReveal: () => void
}) {
  const byId = useMemo(() => new Map(accounts.map((account) => [account.id as string, account])), [accounts])
  const targets = arrivals.flatMap((entry) => entry.targetPostId === null ? [] : [entry.targetPostId]).join(",")
  const ready = useAtomValue(targetsReadAtom(targets))
  // A fixed number of hook calls: one per face the pill can show.
  const first = useFace(arrivals[0], byId)
  const second = useFace(arrivals[1], byId)
  const third = useFace(arrivals[2], byId)
  const faces = useMemo(
    () => [first, second, third].filter((face): face is PillFace => face !== null).slice(0, FACES),
    [first, second, third]
  )
  const reveal = useCallback(() => {
    onReveal()
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })
  }, [onReveal])

  return (
    <NewItemsPill
      count={ready ? arrivals.length : 0}
      faces={faces}
      label="New suggestions"
      onReveal={reveal}
    />
  )
}

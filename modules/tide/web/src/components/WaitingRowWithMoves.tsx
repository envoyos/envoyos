import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { postUrl } from "@envoyos/tide-domain/notifications/Messages"
import type { WaitingPerson } from "@envoyos/tide-domain/people/Person"
import type { AccountRef } from "@envoyos/tide-ui/tide/account-avatar"
import { WaitingRow } from "@envoyos/tide-ui/tide/people/waiting-row"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback, useMemo } from "react"
import { openSuggestionsAtom } from "../atoms/suggestions.ts"
import { useAskAbout } from "../hooks/useAskAbout.ts"
import { useWaitingDone } from "../hooks/useWaitingDone.ts"
import { SuggestionRowWithMoves } from "./SuggestionRowWithMoves.tsx"

/**
 * Someone waiting for an account's answer, wherever they show (Home, People): the row, the reply tide drafted for
 * their post with its own moves, Ask on their post, and Done with Undo.
 */
export function WaitingRowWithMoves({ waiting, account, accountRef, timeZone }: {
  readonly waiting: WaitingPerson
  readonly account: Account
  /** Shows which account they wait on: for a list of several accounts. */
  readonly accountRef?: AccountRef
  readonly timeZone: string
}) {
  const open = useAtomValue(openSuggestionsAtom(account.id))
  const ask = useAskAbout(waiting.post.post.id, account.id)
  const markDone = useWaitingDone()
  const done = useCallback(() => markDone(waiting), [markDone, waiting])
  const since = useMemo(() => DateTime.toDate(waiting.waitingSince), [waiting.waitingSince])

  const drafted = waiting.suggestionId === null || !AsyncResult.isSuccess(open) ?
    undefined :
    open.value.items.find((suggestion) => suggestion.id === waiting.suggestionId)

  return (
    <WaitingRow
      person={waiting.person}
      standing={waiting.standing}
      waitingSince={since}
      text={waiting.post.post.text}
      postUrl={postUrl(waiting.post.post.id)}
      href={`/people/${waiting.person.handle}`}
      onAsk={ask}
      onDone={done}
      {...(accountRef === undefined ? {} : { account: accountRef })}
      {...(drafted === undefined ?
        {} :
        {
          reply: <SuggestionRowWithMoves suggestion={drafted} account={account} timeZone={timeZone} density="compact" />
        })}
    />
  )
}

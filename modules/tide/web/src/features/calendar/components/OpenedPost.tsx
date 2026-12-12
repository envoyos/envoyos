import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@envoyos/tide-ui/sheet"
import { Spinner } from "@envoyos/tide-ui/spinner"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback } from "react"
import { SuggestionRowWithMoves } from "../../../components/SuggestionRowWithMoves.tsx"
import { suggestionAtom } from "../atoms/calendar.ts"

/**
 * A block opened from the calendar, in a sheet: the same row and moves as on Home (schedule or move it, unschedule it
 * back to the tray, keep, post, edit, note or skip it).
 */
export function OpenedPost({
  id,
  account,
  timeZone,
  onClose
}: {
  /** The suggestion opened; `null` when none is. */
  readonly id: Suggestion["id"] | null
  readonly account: Account | undefined
  readonly timeZone: string
  readonly onClose: () => void
}) {
  const openChange = useCallback((open: boolean) => {
    if (!open) onClose()
  }, [onClose])
  return (
    <Sheet open={id !== null && account !== undefined} onOpenChange={openChange}>
      <SheetContent size="lg">
        <SheetHeader>
          <SheetTitle>On the calendar</SheetTitle>
        </SheetHeader>
        <SheetBody className="px-0">
          {id === null || account === undefined ?
            null :
            <OpenedSuggestion id={id} account={account} timeZone={timeZone} />}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

function OpenedSuggestion({ id, account, timeZone }: {
  readonly id: Suggestion["id"]
  readonly account: Account
  readonly timeZone: string
}) {
  const result = useAtomValue(suggestionAtom(id))
  const retry = useAtomRefresh(suggestionAtom(id))
  if (AsyncResult.isFailure(result)) {
    return <LoadProblem onRetry={retry} className="m-5">Couldn't load this post.</LoadProblem>
  }
  if (!AsyncResult.isSuccess(result)) {
    return <Spinner label="Loading the post" className="m-5" />
  }
  return <SuggestionRowWithMoves suggestion={result.value.suggestion} account={account} timeZone={timeZone} />
}

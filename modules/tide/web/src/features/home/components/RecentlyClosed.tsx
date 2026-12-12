import { TZDate } from "@date-fns/tz"
import { useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { restorable } from "@envoyos/tide-domain/suggestions/Lifecycle"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@envoyos/tide-ui/collapsible"
import { ClosedRow } from "@envoyos/tide-ui/tide/suggestions/closed-row"
import { format, startOfDay } from "date-fns"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useAccountRef } from "../../../hooks/useAccountRef.ts"
import { useSuggestionMoves } from "../../../hooks/useSuggestionMoves.ts"
import { scopedClosedAtom } from "../atoms/home.ts"

const STATUS: Partial<Record<Suggestion["status"], string>> = {
  posted: "Posted",
  skipped: "Skipped",
  expired: "Expired"
}

function ClosedItem({ suggestion, account, timeZone, now }: {
  readonly suggestion: Suggestion
  readonly account: Account
  readonly timeZone: string
  readonly now: number
}) {
  const ref = useAccountRef(account)
  const { restore, unpost } = useSuggestionMoves(suggestion, account, timeZone)
  // A skip can be undone for a week; a post always, back to where it was.
  const undo = suggestion.status === "skipped" && restorable(suggestion.updatedAt, DateTime.makeUnsafe(now))
    ? restore
    : suggestion.status === "posted"
    ? unpost
    : undefined
  return (
    <ClosedRow
      suggestion={suggestion}
      account={ref}
      status={STATUS[suggestion.status] ?? "Closed"}
      time={format(new TZDate(suggestion.updatedAt.epochMilliseconds, timeZone), "h:mm a")}
      onUndo={undo}
    />
  )
}

/** "Recently closed": what was posted, skipped or expired today, folded until opened, with Undo where allowed. */
export function RecentlyClosed({ accounts, timeZone, now }: {
  readonly accounts: ReadonlyMap<string, Account>
  readonly timeZone: string
  readonly now: number
}) {
  const since = startOfDay(new TZDate(now, timeZone)).toISOString()
  const closed = useAtomValue(scopedClosedAtom(since))
  if (!AsyncResult.isSuccess(closed) || closed.value.length === 0) return null
  const count = closed.value.length
  return (
    <Collapsible className="flex flex-col">
      <CollapsibleTrigger className="h-11 self-start text-[14px]">
        Recently closed
        <span className="font-normal text-fg-subtle tabular">{count}</span>
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <ul className="flex flex-col divide-y divide-divider">
          {closed.value.map((suggestion) => {
            const account = accounts.get(suggestion.accountId)
            return account === undefined ?
              null :
              <ClosedItem key={suggestion.id} suggestion={suggestion} account={account} timeZone={timeZone} now={now} />
          })}
        </ul>
      </CollapsiblePanel>
    </Collapsible>
  )
}

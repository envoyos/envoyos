import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { goalAtom } from "../atoms/results.ts"
import { GoalCard } from "./GoalCard.tsx"

function AccountGoal({ account, named, timeZone }: {
  readonly account: Account
  readonly named: boolean
  readonly timeZone: string
}) {
  const goal = useAtomValue(goalAtom(account.id))
  const retry = useAtomRefresh(goalAtom(account.id))
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {named ? <p className="text-[13px] leading-5 font-medium text-fg-muted">@{account.handle}</p> : null}
      <GoalCard goal={goal} timeZone={timeZone} onRetry={retry} />
    </div>
  )
}

/** The follower goal of each verified account shown, side by side; the handle is named once there are several. */
export function GoalCards({ timeZone, picked }: { readonly timeZone: string; readonly picked: string | undefined }) {
  const accounts = useAtomValue(scopedAccountsAtom)
  if (!AsyncResult.isSuccess(accounts)) return null
  const verified = accounts.value.filter((account) => account.verifiedAt !== null && (!picked || account.id === picked))
  if (verified.length === 0) return null
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-2 xl:grid-cols-3">
      {verified.map((account) => (
        <AccountGoal key={account.id} account={account} named={verified.length > 1} timeZone={timeZone} />
      ))}
    </div>
  )
}

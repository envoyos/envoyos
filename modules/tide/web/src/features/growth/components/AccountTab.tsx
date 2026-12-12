import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { buttonVariants } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { cn } from "@envoyos/tide-ui/lib/cn"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { ExternalLinkIcon, TrendingUpIcon, WavesIcon } from "lucide-react"
import type { ReactNode } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { AccountPicker } from "../../../components/AccountPicker.tsx"

const WAVE = <WavesIcon />
const CHART = <TrendingUpIcon />
const OPEN_ANALYTICS = (
  <a
    href="https://x.com/i/account_analytics"
    target="_blank"
    rel="noreferrer"
    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
  >
    <ExternalLinkIcon aria-hidden="true" />
    Open analytics on X
  </a>
)

/**
 * What the tabs about one account share: its picker (the account in the URL, or the first of those in scope), the
 * states before there is one, and, where the tab needs analytics, the line on how to get them. `extra` sits beside the
 * picker.
 */
export function AccountTab({
  account: picked,
  onAccount,
  extra,
  needsAnalytics,
  children
}: {
  readonly account: string | undefined
  readonly onAccount: (account: AccountId) => void
  readonly extra?: ReactNode
  readonly needsAnalytics: boolean
  readonly children: (account: Account, timeZone: string) => ReactNode
}) {
  const accounts = useAtomValue(scopedAccountsAtom)
  const settings = useAtomValue(settingsAtom)
  const retryAccounts = useAtomRefresh(scopedAccountsAtom)

  if (AsyncResult.isFailure(accounts) || AsyncResult.isFailure(settings)) {
    return <LoadProblem onRetry={retryAccounts}>Couldn't load your accounts.</LoadProblem>
  }
  if (AsyncResult.isSuccess(accounts) && accounts.value.length === 0) {
    return (
      <Empty
        icon={WAVE}
        title="No X accounts yet"
        description="Open X with the tide extension to add an account."
      />
    )
  }
  if (!AsyncResult.isSuccess(accounts) || !AsyncResult.isSuccess(settings)) {
    return <div aria-label="Loading accounts" className="h-9 w-52 rounded-full bg-field" />
  }

  const account = accounts.value.find((entry) => entry.id === picked) ?? accounts.value[0]!
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 empty:hidden">
        <AccountPicker
          accounts={accounts.value}
          picked={account.id}
          onPick={onAccount}
          className="max-w-full flex-nowrap overflow-x-auto px-1 py-1 [scrollbar-width:none]"
        />
        {extra}
      </div>
      {needsAnalytics && account.verifiedAt === null ?
        (
          <Empty
            icon={CHART}
            title="No post analytics yet"
            description={`Open X signed in as @${account.handle} with the extension on, then open your analytics.`}
            actions={OPEN_ANALYTICS}
          />
        ) :
        children(account, settings.value.timeZone)}
    </>
  )
}

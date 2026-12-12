import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { useCallback, useMemo } from "react"
import { useNow } from "../../../hooks/useNow.ts"
import { mixAtom, nicheAtom, recommendationsAtom, trendsAtom } from "../atoms/feed.ts"
import { AccountTab } from "../components/AccountTab.tsx"
import { MixCard } from "../components/MixCard.tsx"
import { NicheCard } from "../components/NicheCard.tsx"
import { PushedCard } from "../components/PushedCard.tsx"
import { SuggestedCard } from "../components/SuggestedCard.tsx"
import { TopicsCard } from "../components/TopicsCard.tsx"
import { TrendsCard } from "../components/TrendsCard.tsx"
import { MIX_WINDOWS, type MixWindow } from "../model/mix.ts"
import type { NicheSearch } from "../model/search.ts"

/**
 * Niche: what X shows one account. Where its For You comes from over a window, the topics in it and the accounts X
 * pushes, how focused its own posts are, the trends of the day and who X suggests it follow.
 */
export function NicheScreen(
  { search, onSearch }: { readonly search: NicheSearch; readonly onSearch: (search: NicheSearch) => void }
) {
  const pick = useCallback((account: AccountId) => onSearch({ ...search, account }), [onSearch, search])
  const pickDays = useCallback((value: string | null) => {
    const found = MIX_WINDOWS.find((window) => window.id === value)
    if (found !== undefined) onSearch({ ...search, days: found.days })
  }, [onSearch, search])
  const window = MIX_WINDOWS.find((entry) => entry.days === search.days) ?? MIX_WINDOWS[1]

  const windows = useMemo(() => (
    <SegmentedControl
      size="sm"
      value={window.id}
      onValueChange={pickDays}
      aria-label="For You over"
      className="ms-auto h-9"
    >
      {MIX_WINDOWS.map((entry) => (
        <SegmentedControlItem key={entry.id} value={entry.id} className="text-[13px]">
          {entry.id}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  ), [pickDays, window.id])

  return (
    <AccountTab
      account={search.account}
      onAccount={pick}
      needsAnalytics={false}
      extra={windows}
    >
      {(account, timeZone) => (
        <AccountNiche
          key={account.id}
          account={account}
          days={window.days}
          window={window.description}
          timeZone={timeZone}
        />
      )}
    </AccountTab>
  )
}

function AccountNiche({
  account,
  days,
  window,
  timeZone
}: {
  readonly account: Account
  readonly days: MixWindow
  readonly window: string
  readonly timeZone: string
}) {
  const id = account.id
  const now = useNow(60_000)
  const mix = useAtomValue(mixAtom(`${id}:${days}`))
  const trends = useAtomValue(trendsAtom(id))
  const recommendations = useAtomValue(recommendationsAtom(id))
  const niche = useAtomValue(nicheAtom(id))
  const retryMix = useAtomRefresh(mixAtom(`${id}:${days}`))
  const retryTrends = useAtomRefresh(trendsAtom(id))
  const retryRecommendations = useAtomRefresh(recommendationsAtom(id))
  const retryNiche = useAtomRefresh(nicheAtom(id))

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <MixCard mix={mix} window={window} onRetry={retryMix} />
          <TopicsCard mix={mix} onRetry={retryMix} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <NicheCard niche={niche} onRetry={retryNiche} />
          <PushedCard mix={mix} onRetry={retryMix} />
        </div>
      </div>
      <details>
        <summary className="cursor-pointer border-t border-divider py-4 text-[17px] font-semibold">
          Trends and suggested accounts
        </summary>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
          <TrendsCard trends={trends} now={now} timeZone={timeZone} onRetry={retryTrends} />
          <SuggestedCard recommendations={recommendations} onRetry={retryRecommendations} />
        </div>
      </details>
    </>
  )
}

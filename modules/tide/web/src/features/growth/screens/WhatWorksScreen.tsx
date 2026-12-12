import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { SegmentedControl, SegmentedControlItem } from "@envoyos/tide-ui/segmented-control"
import { useCallback, useMemo } from "react"
import { bestTimesAtom } from "../../../atoms/bestTimes.ts"
import { byTagAtom, sourcesAtom, type StatsDays } from "../atoms/whatWorks.ts"
import { AccountTab } from "../components/AccountTab.tsx"
import { BestTimesCard } from "../components/BestTimesCard.tsx"
import { ByTagCard } from "../components/ByTagCard.tsx"
import { SourcesCard } from "../components/SourcesCard.tsx"
import type { WhatWorksSearch } from "../model/search.ts"

const RANGES: ReadonlyArray<readonly [StatsDays, string]> = [["28", "28 days"], ["90", "90 days"]]

function RangePicker({ days, onDays }: { readonly days: StatsDays; readonly onDays: (days: StatsDays) => void }) {
  const change = useCallback((value: string | null) => {
    if (value === "28" || value === "90") onDays(value)
  }, [onDays])
  return (
    <SegmentedControl size="sm" value={days} onValueChange={change} aria-label="Range">
      {RANGES.map(([value, label]) => (
        <SegmentedControlItem key={value} value={value} className="px-2.5 text-[13px]">{label}</SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

/**
 * What works: the account's posts by tag against its median, where its suggestions came from and what became of them,
 * over 28 or 90 days, and when its audience is on.
 */
export function WhatWorksScreen(
  { search, onSearch }: { readonly search: WhatWorksSearch; readonly onSearch: (search: WhatWorksSearch) => void }
) {
  const days: StatsDays = search.days === 90 ? "90" : "28"
  const pick = useCallback(
    (account: AccountId) => onSearch({ account, ...(search.days === undefined ? {} : { days: search.days }) }),
    [onSearch, search.days]
  )
  const setDays = useCallback(
    (next: StatsDays) =>
      onSearch({
        ...(search.account === undefined ? {} : { account: search.account }),
        ...(next === "90" ? { days: 90 as const } : {})
      }),
    [onSearch, search.account]
  )
  const picker = useMemo(() => <RangePicker days={days} onDays={setDays} />, [days, setDays])
  return (
    <AccountTab account={search.account} onAccount={pick} extra={picker} needsAnalytics>
      {(account) => <AccountWhatWorks key={account.id} account={account} days={days} />}
    </AccountTab>
  )
}

function AccountWhatWorks({ account, days }: { readonly account: Account; readonly days: StatsDays }) {
  const byTag = useAtomValue(byTagAtom(account.id)(days))
  const sources = useAtomValue(sourcesAtom(account.id)(days))
  const grid = useAtomValue(bestTimesAtom(account.id))
  const retryByTag = useAtomRefresh(byTagAtom(account.id)(days))
  const retrySources = useAtomRefresh(sourcesAtom(account.id)(days))
  const retryGrid = useAtomRefresh(bestTimesAtom(account.id))
  return (
    <div className="flex flex-col gap-5">
      <ByTagCard byTag={byTag} days={days} onRetry={retryByTag} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <SourcesCard sources={sources} days={days} onRetry={retrySources} />
        <BestTimesCard grid={grid} onRetry={retryGrid} />
      </div>
    </div>
  )
}

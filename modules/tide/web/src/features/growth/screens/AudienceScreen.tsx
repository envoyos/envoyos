import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import { useCallback } from "react"
import { audienceAtom } from "../../../atoms/results.ts"
import { closestAtom, newFollowersAtom } from "../atoms/results.ts"
import { AccountTab } from "../components/AccountTab.tsx"
import { AudienceCard } from "../components/AudienceCard.tsx"
import { PeopleCard } from "../components/PeopleCard.tsx"
import type { PostsSearch } from "../model/search.ts"

/** Audience: who the account's followers are, and the people around it. */
export function AudienceScreen(
  { search, onSearch }: { readonly search: PostsSearch; readonly onSearch: (search: PostsSearch) => void }
) {
  const pick = useCallback((account: AccountId) => onSearch({ account }), [onSearch])
  return (
    <AccountTab account={search.account} onAccount={pick} needsAnalytics>
      {(account) => <AccountAudience key={account.id} account={account} />}
    </AccountTab>
  )
}

function AccountAudience({ account }: { readonly account: Account }) {
  const id = account.id
  const audience = useAtomValue(audienceAtom(id))
  const closest = useAtomValue(closestAtom(id))
  const newFollowers = useAtomValue(newFollowersAtom(id))
  const retryAudience = useAtomRefresh(audienceAtom(id))
  const retryClosest = useAtomRefresh(closestAtom(id))
  const retryNew = useAtomRefresh(newFollowersAtom(id))
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <AudienceCard audience={audience} onRetry={retryAudience} />
      <PeopleCard
        closest={closest}
        newFollowers={newFollowers}
        onRetryClosest={retryClosest}
        onRetryNew={retryNew}
      />
    </div>
  )
}

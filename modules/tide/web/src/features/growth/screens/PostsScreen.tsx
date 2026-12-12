import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { AccountId } from "@envoyos/tide-domain/Ids"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useCallback, useMemo } from "react"
import { growthAtom, resultPostsAtom } from "../../../atoms/results.ts"
import { patternsAtom, postedSuggestionsAtom } from "../atoms/results.ts"
import { AccountTab } from "../components/AccountTab.tsx"
import { FollowersCard } from "../components/FollowersCard.tsx"
import { PostsSection } from "../components/PostsSection.tsx"
import type { PostsSearch } from "../model/search.ts"
import { rowsOf } from "../model/table.ts"

/**
 * Posts: how one account's own posts did. Its followers over time with the posts behind each jump, then every post
 * with its checkpoints and the suggestion it came from.
 */
export function PostsScreen(
  { search, onSearch }: { readonly search: PostsSearch; readonly onSearch: (search: PostsSearch) => void }
) {
  const pick = useCallback((account: AccountId) => onSearch({ account }), [onSearch])
  return (
    <AccountTab account={search.account} onAccount={pick} needsAnalytics>
      {(account, timeZone) => <AccountPosts key={account.id} account={account} timeZone={timeZone} />}
    </AccountTab>
  )
}

function AccountPosts({ account, timeZone }: { readonly account: Account; readonly timeZone: string }) {
  const id = account.id
  const posts = useAtomValue(resultPostsAtom(id))
  const posted = useAtomValue(postedSuggestionsAtom(id))
  const patterns = useAtomValue(patternsAtom(id))
  const growth = useAtomValue(growthAtom(id))

  const retryPatterns = useAtomRefresh(patternsAtom(id))
  const retryPosts = useAtomRefresh(resultPostsAtom(id))
  const retryPosted = useAtomRefresh(postedSuggestionsAtom(id))
  const retryGrowth = useAtomRefresh(growthAtom(id))
  const retryTable = useCallback(() => {
    retryPatterns()
    retryPosts()
    retryPosted()
  }, [retryPosted, retryPosts, retryPatterns])

  const rows = useMemo(
    () =>
      AsyncResult.isSuccess(posts) && AsyncResult.isSuccess(posted) ?
        rowsOf(posts.value.items, posted.value.items) :
        undefined,
    [posted, posts]
  )

  return (
    <>
      <PostsSection
        limited={AsyncResult.isSuccess(posts) && posts.value.nextPageToken !== null}
        rows={rows}
        patterns={AsyncResult.isSuccess(patterns) ? patterns.value : undefined}
        failed={AsyncResult.isFailure(patterns) || AsyncResult.isFailure(posts) || AsyncResult.isFailure(posted)}
        timeZone={timeZone}
        onRetry={retryTable}
      />
      <FollowersCard growth={growth} timeZone={timeZone} onRetry={retryGrowth} />
    </>
  )
}

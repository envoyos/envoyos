import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import type { Account } from "@envoyos/tide-domain/accounts/Account"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { Button } from "@envoyos/tide-ui/button"
import { Empty } from "@envoyos/tide-ui/empty"
import { LoadProblem } from "@envoyos/tide-ui/tide/load-problem"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { LibraryIcon, SearchIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { accountScopeAtom, scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { Page } from "../../../components/layout/Page.tsx"
import { usePaged } from "../../../hooks/usePaged.ts"
import { searchPages } from "../atoms/library.ts"
import { LibraryLayout } from "../components/LibraryLayout.tsx"
import { LibraryToolbar } from "../components/LibraryToolbar.tsx"
import { PostResults, POSTS_LOADING } from "../components/PostResults.tsx"
import { type LibrarySearch, withSearch } from "../model/search.ts"

const GLASS = <SearchIcon />
const CARD = <LibraryIcon />

const cardOf = (card: PostCard) => card
const NO_ACCOUNTS: ReadonlyArray<Account> = []

/**
 * The library: every post the user's accounts saw, searched by words and filtered by account, author, time, media,
 * likes, what the user did and where X showed it, all from the URL; newest first, or by relevance with words.
 */
export function LibraryScreen({
  search,
  onSearch
}: {
  readonly search: LibrarySearch
  readonly onSearch: (search: LibrarySearch) => void
}) {
  const accounts = useAtomValue(scopedAccountsAtom)
  const scope = useAtomValue(accountScopeAtom)
  const retryAccounts = useAtomRefresh(scopedAccountsAtom)
  // The search filters by one account: with one picked it scopes to it, with several the toolbar's filter stays.
  const scoped = scope.length === 1 ? scope[0] : undefined

  const query = JSON.stringify(scoped === undefined ? { search } : { search, scoped })
  const list = usePaged(searchPages.pages, searchPages.page, query)
  const change = useCallback(
    (next: Parameters<typeof withSearch>[1]) => onSearch(withSearch(search, next)),
    [onSearch, search]
  )
  const clear = useCallback(() => onSearch({}), [onSearch])
  const showAll = useMemo(() => <Button variant="secondary" onClick={clear}>Clear the search</Button>, [clear])
  const searching = Object.keys(search).length > 0

  if (AsyncResult.isFailure(accounts)) {
    return (
      <Page title="Library">
        <LoadProblem onRetry={retryAccounts}>Couldn't load your accounts.</LoadProblem>
      </Page>
    )
  }

  const body = list.failed ?
    <LoadProblem onRetry={list.retry}>Couldn't load your library.</LoadProblem> :
    list.items === undefined ?
    POSTS_LOADING :
    list.items.length === 0 ?
    searching ?
      <Empty icon={GLASS} title="No posts match" actions={showAll} /> :
      (
        <Empty
          icon={CARD}
          title="Your library is empty"
          description="Browse X with the extension to start collecting posts."
        />
      ) :
    <PostResults list={list} items={list.items} cardOf={cardOf} label="Posts" />

  return (
    <LibraryLayout>
      <LibraryToolbar
        search={search}
        accounts={AsyncResult.isSuccess(accounts) ? accounts.value : NO_ACCOUNTS}
        scoped={scoped !== undefined}
        empty={!searching && list.items?.length === 0}
        onChange={change}
      />
      {body}
    </LibraryLayout>
  )
}

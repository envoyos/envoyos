import { createFileRoute } from "@tanstack/react-router"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../../../atoms/accounts.ts"
import { growthAtom, resultPostsAtom } from "../../../../atoms/results.ts"
import { settingsAtom } from "../../../../atoms/settings.ts"
import { patternsAtom, postedSuggestionsAtom } from "../../../../features/growth/atoms/results.ts"
import { PostsSearch } from "../../../../features/growth/model/search.ts"
import { PostsScreen } from "../../../../features/growth/screens/PostsScreen.tsx"
import { browserRegistry, preload } from "../../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/growth/posts/")({
  // Params that don't read (an old link) leave the first account, never an error page.
  validateSearch: (search: Record<string, unknown>): PostsSearch =>
    Option.getOrElse(Schema.decodeUnknownOption(PostsSearch)(search), () => ({})),
  head: () => ({ meta: [{ title: pageTitle("Posts") }] }),
  loaderDeps: ({ search }) => ({ account: search.account }),
  // The account's data is read before the screen shows, so its cards land together instead of one by one.
  loader: async ({ deps }) => {
    await preload([scopedAccountsAtom, settingsAtom])
    const accounts = browserRegistry.get(scopedAccountsAtom)
    if (!AsyncResult.isSuccess(accounts)) return
    const account = accounts.value.find((entry) => entry.id === deps.account) ?? accounts.value[0]
    if (account === undefined || account.verifiedAt === null) return
    await preload([
      resultPostsAtom(account.id),
      postedSuggestionsAtom(account.id),
      patternsAtom(account.id),
      growthAtom(account.id)
    ])
  },
  component: PostsRoute
})

// Picking another account replaces the entry, so Back leaves Posts rather than stepping through accounts.
function PostsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearch = useCallback((next: PostsSearch) => void navigate({ search: next, replace: true }), [navigate])
  return <PostsScreen search={search} onSearch={onSearch} />
}

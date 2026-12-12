import { createFileRoute } from "@tanstack/react-router"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { healthAtom } from "../../../features/growth/atoms/health.ts"
import { PostsSearch } from "../../../features/growth/model/search.ts"
import { HealthScreen } from "../../../features/growth/screens/HealthScreen.tsx"
import { browserRegistry, preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/growth/health")({
  validateSearch: (search: Record<string, unknown>): PostsSearch =>
    Option.getOrElse(Schema.decodeUnknownOption(PostsSearch)(search), () => ({})),
  head: () => ({ meta: [{ title: pageTitle("Health") }] }),
  loaderDeps: ({ search }) => ({ account: search.account }),
  loader: async ({ deps }) => {
    await preload([scopedAccountsAtom, settingsAtom])
    const accounts = browserRegistry.get(scopedAccountsAtom)
    if (!AsyncResult.isSuccess(accounts)) return
    const account = accounts.value.find((entry) => entry.id === deps.account) ?? accounts.value[0]
    if (account === undefined) return
    await preload([healthAtom(account.id)])
  },
  component: HealthRoute
})

function HealthRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearch = useCallback((next: PostsSearch) => void navigate({ search: next, replace: true }), [navigate])
  return <HealthScreen search={search} onSearch={onSearch} />
}

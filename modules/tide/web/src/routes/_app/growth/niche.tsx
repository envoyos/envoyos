import { createFileRoute } from "@tanstack/react-router"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { scopedAccountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { accountFeedAtoms } from "../../../features/growth/atoms/feed.ts"
import { MIX_WINDOWS } from "../../../features/growth/model/mix.ts"
import { NicheSearch } from "../../../features/growth/model/search.ts"
import { NicheScreen } from "../../../features/growth/screens/NicheScreen.tsx"
import { browserRegistry, preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/growth/niche")({
  validateSearch: (search: Record<string, unknown>): NicheSearch =>
    Option.getOrElse(Schema.decodeUnknownOption(NicheSearch)(search), () => ({})),
  head: () => ({ meta: [{ title: pageTitle("Niche") }] }),
  loaderDeps: ({ search }) => ({ account: search.account, days: search.days }),
  // The account's data is read before the screen shows, so its cards land together instead of one by one.
  loader: async ({ deps }) => {
    await preload([scopedAccountsAtom, settingsAtom])
    const accounts = browserRegistry.get(scopedAccountsAtom)
    if (!AsyncResult.isSuccess(accounts)) return
    const account = accounts.value.find((entry) => entry.id === deps.account) ?? accounts.value[0]
    const days = MIX_WINDOWS.find((window) => window.days === deps.days)?.days ?? 7
    if (account !== undefined) await preload(accountFeedAtoms(account.id, days))
  },
  component: NicheRoute
})

// Picking another account or window replaces the entry, so Back leaves Niche rather than stepping through them.
function NicheRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const onSearch = useCallback((next: NicheSearch) => void navigate({ search: next, replace: true }), [navigate])
  return <NicheScreen search={search} onSearch={onSearch} />
}

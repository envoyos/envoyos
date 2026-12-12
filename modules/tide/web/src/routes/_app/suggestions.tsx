import { useAtomValue } from "@effect/atom-react/Hooks"
import { createFileRoute } from "@tanstack/react-router"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { useCallback } from "react"
import { useDocumentTitle } from "usehooks-ts"
import { accountOverviewsAtom, scopedAccountsAtom } from "../../atoms/accounts.ts"
import { settingsAtom } from "../../atoms/settings.ts"
import { scopedOpenSuggestionsAtom } from "../../atoms/suggestions.ts"
import { homeWaitingAtom } from "../../features/home/atoms/home.ts"
import { HomeSearch } from "../../features/home/model/search.ts"
import { SuggestionsScreen } from "../../features/home/screens/SuggestionsScreen.tsx"
import { browserRegistry, preload } from "../../lib/atomRegistry.ts"
import { pageTitle } from "../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/suggestions")({
  // Each param is read on its own: one that no longer reads (an old link) is dropped, never an error page.
  validateSearch: (search: Record<string, unknown>): HomeSearch => ({
    ...Option.getOrElse(Schema.decodeUnknownOption(HomeSearch)({ show: search["show"] }), () => ({})),
    ...Option.getOrElse(Schema.decodeUnknownOption(HomeSearch)({ order: search["order"] }), () => ({}))
  }),
  head: () => ({ meta: [{ title: pageTitle("Suggestions", browserRegistry.get(homeWaitingAtom)) }] }),
  loader: () =>
    preload([
      scopedAccountsAtom,
      accountOverviewsAtom,
      settingsAtom,
      scopedOpenSuggestionsAtom
    ]),
  component: SuggestionsRoute
})

// The tab's title keeps the count the sidebar shows. Filters replace the history entry, so Back leaves Suggestions.
function SuggestionsRoute() {
  useDocumentTitle(pageTitle("Suggestions", useAtomValue(homeWaitingAtom)))
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const change = useCallback((next: HomeSearch) => void navigate({ search: next, replace: true }), [navigate])
  return <SuggestionsScreen search={search} onSearch={change} />
}

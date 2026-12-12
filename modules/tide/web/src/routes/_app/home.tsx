import { createFileRoute } from "@tanstack/react-router"
import { accountOverviewsAtom, scopedAccountsAtom } from "../../atoms/accounts.ts"
import { settingsAtom } from "../../atoms/settings.ts"
import { scopedOpenSuggestionsAtom } from "../../atoms/suggestions.ts"
import { scopedWaitingAtom } from "../../atoms/waiting.ts"
import { HomeScreen } from "../../features/home/screens/HomeScreen.tsx"
import { preload } from "../../lib/atomRegistry.ts"
import { pageTitle } from "../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/home")({
  head: () => ({ meta: [{ title: pageTitle("Home") }] }),
  loader: () =>
    preload([scopedAccountsAtom, accountOverviewsAtom, settingsAtom, scopedOpenSuggestionsAtom, scopedWaitingAtom]),
  component: HomeScreen
})

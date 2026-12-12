import { createFileRoute } from "@tanstack/react-router"
import { accountsAtom } from "../../../atoms/accounts.ts"
import { settingsAtom } from "../../../atoms/settings.ts"
import { AccountScreen } from "../../../features/settings/screens/AccountScreen.tsx"
import { preload } from "../../../lib/atomRegistry.ts"
import { pageTitle } from "../../../lib/documentHead.ts"

export const Route = createFileRoute("/_app/settings/accounts_/$accountId")({
  head: () => ({ meta: [{ title: pageTitle("X account") }] }),
  loader: () => preload([accountsAtom, settingsAtom]),
  component: AccountRoute
})
function AccountRoute() {
  const { accountId } = Route.useParams()
  return <AccountScreen key={accountId} id={accountId} />
}

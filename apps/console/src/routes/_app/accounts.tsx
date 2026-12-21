import { createFileRoute } from "@tanstack/react-router"
import { AccountsScreen } from "../../features/connections/screens/AccountsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/accounts")({
  staticData: { page: "accounts", detailPage: true },
  loader: preloadView("accounts"),
  component: AccountsScreen
})

import { createFileRoute } from "@tanstack/react-router"

import { AccountScreen } from "../../../features/connections/screens/AccountScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/accounts/$connectionId")({
  staticData: { page: "accounts", detailPage: true },
  loader: preloadView("accounts"),
  component: AccountScreen
})

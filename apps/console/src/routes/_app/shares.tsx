import { createFileRoute } from "@tanstack/react-router"
import { SharesScreen } from "../../features/access/screens/SharesScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/shares")({
  staticData: { page: "shares", detailPage: true },
  loader: preloadView("shares"),
  component: SharesScreen
})

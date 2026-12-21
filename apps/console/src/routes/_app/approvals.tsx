import { createFileRoute } from "@tanstack/react-router"
import { ApprovalsScreen } from "../../features/execution/screens/ApprovalsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/approvals")({
  staticData: { page: "approvals", detailPage: true },
  loader: preloadView("approvals"),
  component: ApprovalsScreen
})

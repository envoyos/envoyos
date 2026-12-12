import { createFileRoute } from "@tanstack/react-router"
import { InboxScreen } from "../../features/activity/screens/InboxScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/inbox")({
  staticData: { page: "inbox", detailPage: true },
  loader: preloadView("inbox"),
  component: InboxScreen
})

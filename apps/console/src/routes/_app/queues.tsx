import { createFileRoute } from "@tanstack/react-router"
import { QueuesScreen } from "../../features/execution/screens/QueuesScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/queues")({
  staticData: { page: "queues" },
  loader: preloadView("queues"),
  component: QueuesScreen
})

import { createFileRoute } from "@tanstack/react-router"
import { RunsScreen } from "../../../features/execution/screens/RunsScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/runs/")({
  staticData: { page: "runs" },
  loader: preloadView("runs"),
  component: RunsScreen
})

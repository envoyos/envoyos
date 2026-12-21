import { createFileRoute } from "@tanstack/react-router"

import { RunScreen } from "../../../features/execution/screens/RunScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/runs/$runId")({
  staticData: { page: "runs", detailPage: true },
  loader: preloadView("runs"),
  component: RunScreen
})

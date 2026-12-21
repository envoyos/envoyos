import { createFileRoute } from "@tanstack/react-router"
import { ErrorsScreen } from "../../features/observability/screens/ErrorsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/errors")({
  staticData: { page: "errors", detailPage: true },
  loader: preloadView("errors"),
  component: ErrorsScreen
})

import { createFileRoute } from "@tanstack/react-router"
import { ApplicationsScreen } from "../../../features/platform/screens/ApplicationsScreen.tsx"
import { preloadView } from "../../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/applications/$appId")({
  staticData: { page: "applications" },
  loader: preloadView("applications"),
  component: ApplicationsScreen
})

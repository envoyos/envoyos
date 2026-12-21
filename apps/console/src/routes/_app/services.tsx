import { createFileRoute } from "@tanstack/react-router"
import { ProviderChecks } from "../../features/settings/screens/ProviderChecks.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/services")({
  staticData: { page: "services", detailPage: true },
  loader: preloadView("services"),
  component: ProviderChecks
})

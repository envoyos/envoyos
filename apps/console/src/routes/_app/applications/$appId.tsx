import { createFileRoute, redirect } from "@tanstack/react-router"
import { ApplicationsScreen } from "../../../features/platform/screens/ApplicationsScreen.tsx"
import { linksFor } from "../../../features/shell/model/links.ts"
import { parseRoute, preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/applications/$appId")({
  staticData: { page: "applications" },
  beforeLoad: ({ context, location }) => {
    const { view, params } = parseRoute(location.href, "applications")
    if (params.get("tab") === "logs") {
      throw redirect({ href: linksFor(view, params, context.scenario)("logs"), replace: true })
    }
  },
  loader: preloadView("applications"),
  component: ApplicationsScreen
})

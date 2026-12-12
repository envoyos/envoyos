import { createFileRoute } from "@tanstack/react-router"
import { UsageScreen } from "../../features/intelligence/screens/UsageScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/usage")({
  staticData: { page: "usage", detailPage: true },
  loader: preloadView("usage"),
  component: UsageScreen
})

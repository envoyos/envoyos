import { createFileRoute } from "@tanstack/react-router"
import { DatabaseScreen } from "../../features/data/screens/DatabaseScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/database")({
  staticData: { page: "database", detailPage: false },
  loader: preloadView("database"),
  component: DatabaseScreen
})

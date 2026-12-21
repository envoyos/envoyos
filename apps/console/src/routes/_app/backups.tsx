import { createFileRoute } from "@tanstack/react-router"
import { BackupsScreen } from "../../features/data/screens/BackupsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/backups")({
  staticData: { page: "backups", detailPage: true },
  loader: preloadView("backups"),
  component: BackupsScreen
})

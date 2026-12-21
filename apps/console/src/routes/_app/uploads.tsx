import { createFileRoute } from "@tanstack/react-router"
import { UploadsScreen } from "../../features/data/screens/UploadsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/uploads")({
  staticData: { page: "uploads", detailPage: true },
  loader: preloadView("uploads"),
  component: UploadsScreen
})

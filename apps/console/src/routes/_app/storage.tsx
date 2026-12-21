import { createFileRoute } from "@tanstack/react-router"
import { StorageScreen } from "../../features/data/screens/StorageScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/storage")({
  staticData: { page: "storage", detailPage: true },
  loader: preloadView("storage"),
  component: StorageScreen
})

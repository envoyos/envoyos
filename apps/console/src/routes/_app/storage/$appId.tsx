import { createFileRoute } from "@tanstack/react-router"

import { StorageAppScreen } from "../../../features/data/screens/StorageAppScreen.tsx"
import { preloadView } from "../../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/storage/$appId")({
  staticData: { page: "storage", detailPage: true },
  loader: preloadView("storage"),
  component: StorageAppScreen
})

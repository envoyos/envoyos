/**
 * The Retention page in the Data section.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RetentionScreen } from "../../features/data/screens/RetentionScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * Preload the retention status, then render the retention form.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/retention")({
  staticData: { page: "retention", detailPage: false },
  loader: preloadView("retention"),
  component: RetentionScreen
})

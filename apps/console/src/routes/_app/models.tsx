import { createFileRoute } from "@tanstack/react-router"
import { ModelsScreen } from "../../features/intelligence/screens/ModelsScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/models")({
  staticData: { page: "models", detailPage: true },
  loader: preloadView("models"),
  component: ModelsScreen
})

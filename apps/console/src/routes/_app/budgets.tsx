import { createFileRoute } from "@tanstack/react-router"
import { BudgetsScreen } from "../../features/intelligence/screens/BudgetsScreen.tsx"
import { preloadView } from "../../lib/routeView.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/budgets")({
  staticData: { page: "budgets" },
  loader: preloadView("budgets"),
  component: BudgetsScreen
})

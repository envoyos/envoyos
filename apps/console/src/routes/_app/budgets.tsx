import { createFileRoute } from "@tanstack/react-router"
import { BudgetsScreen } from "../../features/intelligence/screens/BudgetsScreen.tsx"
import { preloadView } from "../../lib/view.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/budgets")({
  staticData: { page: "budgets", detailPage: true },
  loader: preloadView("budgets"),
  component: BudgetsScreen
})

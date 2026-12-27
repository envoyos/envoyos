/**
 * The Budgets page: each budget with its balance in the current window.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { budgetsAtom } from "../../features/intelligence/atoms/budgets.ts"
import { IntelligenceSkeleton } from "../../features/intelligence/components/IntelligenceSkeleton.tsx"
import { BudgetsScreen } from "../../features/intelligence/screens/BudgetsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the budgets.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/budgets")({
  staticData: { page: "budgets" },
  loader: ({ context }) => preload(context.registry, budgetsAtom),
  pendingComponent: IntelligenceSkeleton,
  errorComponent: RouteFailure,
  component: BudgetsScreen
})

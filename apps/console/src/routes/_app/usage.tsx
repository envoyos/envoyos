/**
 * The Usage page: AI usage over a date range.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { budgetsAtom } from "../../features/intelligence/atoms/budgets.ts"
import { costsAtom, requestsAtom, usageFrom } from "../../features/intelligence/atoms/usage.ts"
import { UsageSkeleton } from "../../features/intelligence/components/UsageSkeleton.tsx"
import { UsageScreen } from "../../features/intelligence/screens/UsageScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the costs of the last 30 days and the month, the recent requests and the budgets.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/usage")({
  staticData: { page: "usage" },
  loader: ({ context }) => preload(context.registry, costsAtom(usageFrom(30)), requestsAtom, budgetsAtom),
  pendingComponent: UsageSkeleton,
  errorComponent: RouteFailure,
  component: UsageScreen
})

/**
 * The Usage page: AI usage over a date range.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { costsAtom, rangeStart, requestsAtom, usageSummaryAtom } from "../../features/intelligence/atoms/usage.ts"
import { UsageSkeleton } from "../../features/intelligence/components/UsageSkeleton.tsx"
import { UsageScreen } from "../../features/intelligence/screens/UsageScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the last 30 days of costs and usage, and the recent requests.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/usage")({
  staticData: { page: "usage" },
  loader: ({ context }) =>
    preload(context.registry, costsAtom(rangeStart(30)), requestsAtom, usageSummaryAtom(rangeStart(30))),
  pendingComponent: UsageSkeleton,
  errorComponent: RouteFailure,
  component: UsageScreen
})

import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { costsAtom, requestsAtom, usageSummaryAtom } from "../../features/intelligence/atoms/usage.ts"
import { UsageSkeleton } from "../../features/intelligence/components/UsageSkeleton.tsx"
import { UsageScreen } from "../../features/intelligence/screens/UsageScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/usage")({
  staticData: { page: "usage", ownsData: true },
  loader: ({ context }) => preload(context.registry, costsAtom(30), requestsAtom, usageSummaryAtom(30)),
  pendingComponent: UsageSkeleton,
  errorComponent: RouteFailure,
  component: UsageScreen
})

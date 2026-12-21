import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { automationsAtom } from "../../features/execution/atoms/automations.ts"
import { AutomationsSkeleton } from "../../features/execution/components/AutomationsSkeleton.tsx"
import { AutomationsScreen } from "../../features/execution/screens/AutomationsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/automations")({
  staticData: { page: "automations", ownsData: true },
  loader: ({ context }) => preload(context.registry, automationsAtom),
  pendingComponent: AutomationsSkeleton,
  errorComponent: RouteFailure,
  component: AutomationsScreen
})

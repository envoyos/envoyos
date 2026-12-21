import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { bindingsAtom } from "../../features/connections/atoms/bindings.ts"
import { operationsAtom } from "../../features/connections/atoms/tools.ts"
import { ConnectionsSkeleton } from "../../features/connections/components/ConnectionsSkeleton.tsx"
import { IntegrationsScreen } from "../../features/connections/screens/IntegrationsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/integrations")({
  staticData: { page: "integrations", ownsData: true },
  loader: ({ context }) => preload(context.registry, operationsAtom, bindingsAtom),
  pendingComponent: ConnectionsSkeleton,
  errorComponent: RouteFailure,
  component: IntegrationsScreen
})

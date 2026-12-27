/**
 * The Integrations page: the operations connected accounts offer, signed tool releases and a check of one call.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { accountsAtom } from "../../features/connections/atoms/accounts.ts"
import { bindingsAtom } from "../../features/connections/atoms/bindings.ts"
import { operationsAtom } from "../../features/connections/atoms/tools.ts"
import { ConnectionsSkeleton } from "../../features/connections/components/ConnectionsSkeleton.tsx"
import { IntegrationsScreen } from "../../features/connections/screens/IntegrationsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the operations, the accounts that offer them and the app grants that can call them.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/integrations")({
  staticData: { page: "integrations" },
  loader: ({ context }) => preload(context.registry, operationsAtom, accountsAtom, bindingsAtom),
  pendingComponent: ConnectionsSkeleton,
  errorComponent: RouteFailure,
  component: IntegrationsScreen
})

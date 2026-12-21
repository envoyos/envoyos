import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { bindingsAtom } from "../../features/connections/atoms/bindings.ts"
import { ConnectionsSkeleton } from "../../features/connections/components/ConnectionsSkeleton.tsx"
import { BindingsScreen } from "../../features/connections/screens/BindingsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/bindings")({
  staticData: { page: "bindings", detailPage: true, ownsData: true },
  loader: ({ context }) => preload(context.registry, bindingsAtom),
  pendingComponent: ConnectionsSkeleton,
  errorComponent: RouteFailure,
  component: BindingsScreen
})

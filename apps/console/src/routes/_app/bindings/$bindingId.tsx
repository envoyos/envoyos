import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { executionsAtom } from "../../../features/connections/atoms/approvals.ts"
import { bindingsAtom } from "../../../features/connections/atoms/bindings.ts"
import { BindingScreen } from "../../../features/connections/screens/BindingScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/bindings/$bindingId")({
  staticData: { page: "bindings", detailPage: true, ownsData: true },
  loader: ({ context }) => preload(context.registry, bindingsAtom, executionsAtom),
  errorComponent: RouteFailure,
  component: BindingScreen
})

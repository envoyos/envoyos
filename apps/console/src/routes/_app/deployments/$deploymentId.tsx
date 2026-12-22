/**
 * One release, as the running server reports it.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../components/RouteFailure.tsx"
import { deploymentsAtom } from "../../../features/platform/atoms/deployments.ts"
import { DeploymentScreen } from "../../../features/platform/screens/DeploymentScreen.tsx"
import { preload } from "../../../lib/preload.ts"

/**
 * Reads the release from the list. The parent route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/deployments/$deploymentId")({
  staticData: { page: "deployments", detailPage: true },
  loader: ({ context }) => preload(context.registry, deploymentsAtom),
  errorComponent: RouteFailure,
  component: DeploymentScreen
})

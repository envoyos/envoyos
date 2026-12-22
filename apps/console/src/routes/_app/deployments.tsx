/**
 * The Deployments page: releases, newest first.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../components/RouteFailure.tsx"
import { deploymentsAtom } from "../../features/platform/atoms/deployments.ts"
import { DeploymentsSkeleton } from "../../features/platform/components/DeploymentsSkeleton.tsx"
import { DeploymentsScreen } from "../../features/platform/screens/DeploymentsScreen.tsx"
import { preload } from "../../lib/preload.ts"

/**
 * Loads the releases and shows the open one beside the list.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/deployments")({
  staticData: { page: "deployments", detailPage: true },
  loader: ({ context }) => preload(context.registry, deploymentsAtom),
  pendingComponent: DeploymentsSkeleton,
  errorComponent: RouteFailure,
  component: DeploymentsScreen
})

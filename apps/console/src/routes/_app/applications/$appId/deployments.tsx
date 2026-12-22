/**
 * The Deployments tab of one app.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../../components/RouteFailure.tsx"
import { applicationsAtom } from "../../../../features/platform/atoms/applications.ts"
import { deploymentsAtom } from "../../../../features/platform/atoms/deployments.ts"
import { ApplicationDeploymentsTab } from "../../../../features/platform/screens/ApplicationTabs.tsx"
import { preload } from "../../../../lib/preload.ts"

/**
 * The layout route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/applications/$appId/deployments")({
  staticData: { page: "applications", detailPage: true },
  loader: ({ context }) => preload(context.registry, applicationsAtom, deploymentsAtom),
  errorComponent: RouteFailure,
  component: ApplicationDeploymentsTab
})

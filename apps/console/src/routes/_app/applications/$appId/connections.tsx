/**
 * The tab of one app that lists its connections to other apps.
 * @stability unstable
 * @since 0.0.1
 */
import { createFileRoute } from "@tanstack/react-router"

import { RouteFailure } from "../../../../components/RouteFailure.tsx"
import { applicationsAtom } from "../../../../features/platform/atoms/applications.ts"
import { ApplicationConnectionsTab } from "../../../../features/platform/screens/ApplicationTabs.tsx"
import { preload } from "../../../../lib/preload.ts"

/**
 * The layout route renders the pending state, so this one adds none.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export const Route = createFileRoute("/_app/applications/$appId/connections")({
  staticData: { page: "applications", detailPage: true },
  loader: ({ context }) => preload(context.registry, applicationsAtom),
  errorComponent: RouteFailure,
  component: ApplicationConnectionsTab
})
